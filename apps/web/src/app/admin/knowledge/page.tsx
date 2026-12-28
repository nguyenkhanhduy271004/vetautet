"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BookOpenText, DatabaseZap, Pencil, Plus, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiFetch, apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type {
  KnowledgeIndexStats,
  KnowledgeRetrievalResult,
  KnowledgeSource,
  KnowledgeSourceStatus,
  KnowledgeSourceSummary,
  KnowledgeSourceListResponse,
} from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { AdminHeader } from "@/components/AdminHeader";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FieldError, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { RequiredMark } from "@/components/ui/Label";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { SkeletonRow } from "@/components/ui/Skeleton";
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/components/ui/Table";
import { useFormat } from "@/i18n/use-format";
import { useI18n } from "@/i18n/i18n-provider";

const POLL_MS = 3_000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

const statusVariant: Record<KnowledgeSourceStatus, BadgeVariant> = {
  pending: "warning",
  ingesting: "warning",
  ready: "success",
  failed: "danger",
};

const textareaClass =
  "min-h-[320px] w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25";

const TEMPLATE = "# Tiêu đề tài liệu\n\n## Mục thứ nhất\n\nNội dung mục thứ nhất.\n";

type Editor = { mode: "create" | "edit"; slug: string; content: string };

export default function AdminKnowledgePage() {
  const { role, isLoading: authLoading } = useAuth();
  const { t } = useI18n();
  const { formatRelativeTime } = useFormat();

  const [sources, setSources] = useState<KnowledgeSourceSummary[] | null>(null);
  const [stats, setStats] = useState<KnowledgeIndexStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () =>
      apiGet<KnowledgeSourceListResponse>("/admin/knowledge/sources").then(
        (data) => {
          setSources(data.sources);
          setStats(data.index);
        },
        (err) => setError(getErrorMessage(err)),
      ),
    [],
  );

  useEffect(() => {
    if (role !== "ADMIN") return;
    let cancelled = false;
    apiGet<KnowledgeSourceListResponse>("/admin/knowledge/sources").then(
      (data) => {
        if (cancelled) return;
        setSources(data.sources);
        setStats(data.index);
      },
      (err) => !cancelled && setError(getErrorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [role]);

  // While anything is queued or ingesting, refresh the list until it settles.
  const inFlight = sources?.some((s) => s.status === "pending" || s.status === "ingesting") ?? false;
  useEffect(() => {
    if (!inFlight) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [inFlight, load]);

  const notify = (message: string) => {
    setError(null);
    setSuccess(message);
  };

  const syncCatalog = async () => {
    setBusy("sync");
    try {
      await apiPost("/admin/knowledge/catalog/sync");
      notify(t("admin.knowledge.syncQueued"));
      setTimeout(() => void load(), 1_500);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const reingest = async (source: KnowledgeSourceSummary) => {
    setBusy(source.id);
    try {
      await apiPost(`/admin/knowledge/sources/${encodeURIComponent(source.id)}/ingest`);
      notify(t("admin.knowledge.reingestQueued", { title: source.title }));
      setTimeout(() => void load(), 1_000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (source: KnowledgeSourceSummary) => {
    if (!window.confirm(t("admin.knowledge.confirmDelete", { title: source.title }))) return;
    setBusy(source.id);
    try {
      await apiFetch(`/admin/knowledge/sources/${encodeURIComponent(source.id)}`, { method: "DELETE" });
      notify(t("admin.knowledge.deleted", { title: source.title }));
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const openEditor = async (source?: KnowledgeSourceSummary) => {
    setEditorError(null);
    if (!source) {
      setEditor({ mode: "create", slug: "", content: TEMPLATE });
    } else {
      setBusy(source.id);
      try {
        const full = await apiGet<KnowledgeSource>(`/admin/knowledge/sources/${encodeURIComponent(source.id)}`);
        setEditor({ mode: "edit", slug: source.id.replace(/^policy:/, ""), content: full.content });
      } catch (err) {
        setError(getErrorMessage(err));
        return;
      } finally {
        setBusy(null);
      }
    }
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !editor) return;
    const content = await file.text();
    const slug = editor.slug || file.name.replace(/\.(md|markdown|txt)$/i, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    setEditor({ ...editor, slug, content });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    if (!SLUG.test(editor.slug)) {
      setEditorError(t("admin.knowledge.editor.invalidSlug"));
      return;
    }
    setSaving(true);
    setEditorError(null);
    try {
      const saved = await apiFetch<KnowledgeSource>(`/admin/knowledge/policies/${editor.slug}`, {
        method: "PUT",
        body: JSON.stringify({ content: editor.content }),
      });
      setEditor(null);
      notify(t("admin.knowledge.editor.saved", { title: saved.title }));
      await load();
    } catch (err) {
      setEditorError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) return <Spinner label={t("common.loadingAdmin")} />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("common.adminOnly")} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader title={t("admin.knowledge.title")} description={t("admin.knowledge.description")} icon={BookOpenText} />

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {stats
                ? stats.ready
                  ? t("admin.knowledge.stats", { chunks: stats.chunks, entities: stats.entities, relations: stats.relations })
                  : t("admin.knowledge.loading")
                : " "}
            </p>
            <p className="max-w-2xl text-xs text-muted-foreground">{t("admin.knowledge.syncHint")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" onClick={() => void openEditor()}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              {t("admin.knowledge.newPolicy")}
            </Button>
            <Button onClick={() => void syncCatalog()} loading={busy === "sync"}>
              {busy !== "sync" && <DatabaseZap className="h-4 w-4" strokeWidth={1.75} />}
              {t("admin.knowledge.syncCatalog")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <TableContainer className="mt-4">
        <Table className="min-w-[960px]">
          <TableHead>
            <tr>
              <Th className="w-[34%]">{t("admin.knowledge.columns.title")}</Th>
              <Th className="whitespace-nowrap">{t("admin.knowledge.columns.kind")}</Th>
              <Th className="whitespace-nowrap">{t("admin.knowledge.columns.status")}</Th>
              <Th className="whitespace-nowrap">{t("admin.knowledge.columns.size")}</Th>
              <Th className="whitespace-nowrap">{t("admin.knowledge.columns.ingestedAt")}</Th>
              <Th></Th>
            </tr>
          </TableHead>
          <TableBody>
            {!sources && !error && Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}
            {sources && sources.length === 0 && (
              <tr>
                <Td colSpan={6} className="py-10 text-center text-muted-foreground">
                  {t("admin.knowledge.empty")}
                </Td>
              </tr>
            )}
            {sources?.map((source) => (
              <TableRow key={source.id}>
                <Td>
                  <p className="font-medium text-foreground">{source.title}</p>
                  <p className="font-mono text-xs text-muted-foreground">{source.id}</p>
                  {source.status === "failed" && source.error && (
                    <p className="mt-1 line-clamp-2 text-xs text-danger" title={source.error}>
                      {source.error}
                    </p>
                  )}
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge variant={source.kind === "catalog" ? "accent" : "neutral"}>
                    {t(`admin.knowledge.kind.${source.kind}`)}
                  </Badge>
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge variant={statusVariant[source.status]}>{t(`admin.knowledge.status.${source.status}`)}</Badge>
                </Td>
                <Td className="tabular-nums text-muted-foreground">
                  {source.chunkCount} / {source.entityCount}
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {source.ingestedAt ? formatRelativeTime(source.ingestedAt) : t("admin.knowledge.never")}
                </Td>
                <Td>
                  <div className="flex justify-end gap-1 whitespace-nowrap">
                    {source.kind === "policy" && (
                      <Button size="sm" variant="ghost" onClick={() => void openEditor(source)} disabled={busy === source.id}>
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {t("admin.knowledge.actions.edit")}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => void reingest(source)} disabled={busy === source.id}>
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {t("admin.knowledge.actions.reingest")}
                    </Button>
                    {source.kind === "policy" && (
                      <Button size="sm" variant="ghost" onClick={() => void remove(source)} disabled={busy === source.id}>
                        <Trash2 className="h-3.5 w-3.5 text-danger" strokeWidth={1.75} />
                        <span className="text-danger">{t("admin.knowledge.actions.delete")}</span>
                      </Button>
                    )}
                  </div>
                </Td>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {editor && (
        <div ref={editorRef} className="mt-6 scroll-mt-6">
          <Card>
            <CardContent className="p-4">
              <Form onSubmit={save} className="space-y-4">
                <h2 className="text-base font-semibold text-foreground">
                  {editor.mode === "create" ? t("admin.knowledge.editor.createTitle") : t("admin.knowledge.editor.editTitle")}
                </h2>
                <div className="space-y-1">
                  <label htmlFor="kg-slug" className="text-sm font-medium text-foreground">
                    {t("admin.knowledge.editor.slug")}
                    <RequiredMark />
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-muted-foreground">policy:</span>
                    <Input
                      id="kg-slug"
                      required
                      value={editor.slug}
                      disabled={editor.mode === "edit"}
                      onChange={(e) => setEditor({ ...editor, slug: e.target.value.trim().toLowerCase() })}
                      className="max-w-xs font-mono"
                      placeholder="doi-tra-ve"
                    />
                  </div>
                  <FieldError id="kg-slug" />
                  <p className="text-xs text-muted-foreground">{t("admin.knowledge.editor.slugHint")}</p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="kg-content" className="text-sm font-medium text-foreground">
                      {t("admin.knowledge.editor.content")}
                      <RequiredMark />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                      <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {t("admin.knowledge.editor.upload")}
                      <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="sr-only" onChange={(e) => void onUpload(e)} />
                    </label>
                  </div>
                  <textarea
                    id="kg-content"
                    required
                    value={editor.content}
                    onChange={(e) => setEditor({ ...editor, content: e.target.value })}
                    className={textareaClass}
                    spellCheck={false}
                  />
                  <FieldError id="kg-content" />
                  <p className="text-xs text-muted-foreground">{t("admin.knowledge.editor.contentHint")}</p>
                </div>
                <ErrorBanner message={editorError} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEditor(null)}>
                    {t("admin.knowledge.editor.cancel")}
                  </Button>
                  <Button type="submit" loading={saving}>
                    {t("admin.knowledge.editor.save")}
                  </Button>
                </div>
              </Form>
            </CardContent>
          </Card>
        </div>
      )}

      <RetrievalTester />
    </div>
  );
}

function RetrievalTester() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<KnowledgeRetrievalResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await apiPost<KnowledgeRetrievalResult>("/admin/knowledge/search", { query: query.trim(), limit: 4 }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="mt-6">
      <CardContent className="space-y-4 p-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t("admin.knowledge.search.title")}</h2>
          <p className="text-xs text-muted-foreground">{t("admin.knowledge.search.description")}</p>
        </div>
        <form onSubmit={search} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("admin.knowledge.search.placeholder")}
              className="pl-9"
            />
          </div>
          <Button type="submit" loading={loading}>
            {t("admin.knowledge.search.submit")}
          </Button>
        </form>
        <ErrorBanner message={error} />

        {result && (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <section className="space-y-3">
              <h3 className="text-sm font-medium text-foreground">{t("admin.knowledge.search.chunks")}</h3>
              {result.chunks.length === 0 && <p className="text-sm text-muted-foreground">{t("admin.knowledge.search.noResult")}</p>}
              {result.chunks.map((chunk) => (
                <article key={chunk.chunkId} className="rounded-lg border border-border p-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-foreground">
                      {chunk.sourceTitle} › {chunk.heading}
                    </p>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{chunk.score.toFixed(3)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{chunk.content}</p>
                  {chunk.via.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t("admin.knowledge.search.via")} {chunk.via.join(" · ")}
                    </p>
                  )}
                </article>
              ))}
            </section>
            <aside className="space-y-4">
              <section>
                <h3 className="mb-2 text-sm font-medium text-foreground">{t("admin.knowledge.search.entities")}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {result.entities.map((entity) => (
                    <Badge key={entity.name} variant="neutral" title={`${entity.type} · ${entity.score}`}>
                      {entity.name}
                    </Badge>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-medium text-foreground">{t("admin.knowledge.search.facts")}</h3>
                <ul className="space-y-2">
                  {result.facts.map((fact, i) => (
                    <li key={i} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{fact.source}</span>{" "}
                      <span className="font-mono">{fact.type}</span>{" "}
                      <span className="font-medium text-foreground">{fact.target}</span>
                      <br />
                      {fact.description}
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
