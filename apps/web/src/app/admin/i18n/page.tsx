"use client";

import { useEffect, useState } from "react";
import { Languages, RefreshCw, Save, Search } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiFetch, apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type {
  I18nMessageItem,
  I18nMessageListResponse,
  I18nMessageUpdateRequest,
  I18nReloadResponse,
} from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { AdminHeader } from "@/components/AdminHeader";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SkeletonRow } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Td,
  Th,
} from "@/components/ui/Table";
import { useFormat } from "@/i18n/use-format";
import { useI18n } from "@/i18n/i18n-provider";

type Draft = { vi: string; en: string };

const SEARCH_DEBOUNCE_MS = 300;

const textareaClass =
  "min-h-[64px] w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50";

function toDraft(item: I18nMessageItem): Draft {
  return { vi: item.vi ?? "", en: item.en ?? "" };
}

export default function AdminI18nPage() {
  const { role, isLoading: authLoading } = useAuth();
  const { t } = useI18n();
  const { formatRelativeTime } = useFormat();

  const [query, setQuery] = useState("");
  const [items, setItems] = useState<I18nMessageItem[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);

  // Debounced search: refetch the list a moment after the admin stops typing.
  useEffect(() => {
    if (role !== "ADMIN") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setError(null);
      try {
        const q = query.trim();
        const data = await apiGet<I18nMessageListResponse>(
          `/admin/i18n/messages${q ? `?q=${encodeURIComponent(q)}` : ""}`,
        );
        if (cancelled) return;
        setItems(data.items);
        setDrafts(Object.fromEntries(data.items.map((item) => [item.key, toDraft(item)])));
        setRowError({});
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [role, query]);

  const isDirty = (item: I18nMessageItem) => {
    const draft = drafts[item.key];
    return !!draft && (draft.vi !== (item.vi ?? "") || draft.en !== (item.en ?? ""));
  };

  const updateDraft = (key: string, field: keyof Draft, value: string) => {
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  };

  const handleSave = async (item: I18nMessageItem) => {
    const draft = drafts[item.key];
    if (!draft) return;
    const body: I18nMessageUpdateRequest = {};
    if (draft.vi !== (item.vi ?? "")) body.vi = draft.vi;
    if (draft.en !== (item.en ?? "")) body.en = draft.en;

    setSavingKey(item.key);
    setSuccess(null);
    setRowError((prev) => ({ ...prev, [item.key]: "" }));
    try {
      const updated = await apiFetch<I18nMessageItem>(
        `/admin/i18n/messages/${encodeURIComponent(item.key)}`,
        { method: "PUT", body: JSON.stringify(body) },
      );
      setItems((prev) => prev?.map((i) => (i.key === item.key ? updated : i)) ?? prev);
      setDrafts((prev) => ({ ...prev, [item.key]: toDraft(updated) }));
      setSuccess(t("admin.i18n.saved", { key: item.key }));
    } catch (err) {
      setRowError((prev) => ({ ...prev, [item.key]: getErrorMessage(err) }));
    } finally {
      setSavingKey(null);
    }
  };

  const handleReload = async () => {
    setReloading(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await apiPost<I18nReloadResponse>("/admin/i18n/reload");
      setSuccess(t("admin.i18n.reloaded", { count: data.count }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setReloading(false);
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
      <AdminHeader
        title={t("admin.i18n.title")}
        description={t("admin.i18n.description")}
        icon={Languages}
      />

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("admin.i18n.searchPlaceholder")}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-3">
              {items && (
                <span className="text-xs font-medium text-muted-foreground">
                  {t("admin.i18n.total", { count: items.length })}
                </span>
              )}
              <Button variant="outline" onClick={() => void handleReload()} loading={reloading}>
                {!reloading && <RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
                {t("admin.i18n.reload")}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("admin.i18n.placeholdersHint")}</p>
        </CardContent>
      </Card>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <TableContainer className="mt-4">
        <Table className="min-w-[860px]">
          <TableHead>
            <tr>
              <Th className="w-[24%]">{t("admin.i18n.columns.key")}</Th>
              <Th className="w-[33%]">{t("admin.i18n.columns.vi")}</Th>
              <Th className="w-[33%]">{t("admin.i18n.columns.en")}</Th>
              <Th></Th>
            </tr>
          </TableHead>
          <TableBody>
            {!items &&
              !error &&
              Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={4} />)}
            {items && items.length === 0 && (
              <tr>
                <Td colSpan={4} className="py-10 text-center text-muted-foreground">
                  {t("admin.i18n.empty")}
                </Td>
              </tr>
            )}
            {items?.map((item) => {
              const draft = drafts[item.key] ?? toDraft(item);
              const dirty = isDirty(item);
              const saving = savingKey === item.key;
              return (
                <TableRow key={item.key} className="align-top">
                  <Td className="align-top">
                    <p className="break-all font-mono text-xs font-semibold">{item.key}</p>
                    {item.updatedAt && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("admin.i18n.updatedAt", { time: formatRelativeTime(item.updatedAt) })}
                      </p>
                    )}
                    {rowError[item.key] && (
                      <p className="mt-1 text-xs text-danger">{rowError[item.key]}</p>
                    )}
                  </Td>
                  <Td className="align-top">
                    <textarea
                      value={draft.vi}
                      onChange={(e) => updateDraft(item.key, "vi", e.target.value)}
                      disabled={saving}
                      aria-label={`${item.key} – ${t("admin.i18n.columns.vi")}`}
                      className={textareaClass}
                    />
                  </Td>
                  <Td className="align-top">
                    <textarea
                      value={draft.en}
                      onChange={(e) => updateDraft(item.key, "en", e.target.value)}
                      disabled={saving}
                      aria-label={`${item.key} – ${t("admin.i18n.columns.en")}`}
                      className={textareaClass}
                    />
                  </Td>
                  <Td className="align-top">
                    <Button
                      size="sm"
                      onClick={() => void handleSave(item)}
                      disabled={!dirty}
                      loading={saving}
                    >
                      {!saving && <Save className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      {saving ? t("common.saving") : t("common.save")}
                    </Button>
                  </Td>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}
