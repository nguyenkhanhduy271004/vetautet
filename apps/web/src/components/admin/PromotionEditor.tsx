"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PhaseBadge } from "@/components/admin/PhaseBadge";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { seatClassLabel } from "@/components/SeatMap";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cn } from "@/components/ui/cn";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/hooks/use-api";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { useFormat } from "@/i18n/use-format";
import { apiDelete, apiPatch, apiPost, apiPut, getErrorMessage } from "@/lib/api-client";
import { MAX_DISCOUNT_PERCENT, promotionPhase, salePrice, toVietnamLocal, vietnamTime } from "@/lib/promotion";
import type { Promotion, PromotionItem, PromotionKind } from "@/types/api";

const HOUR = 3600_000;
/** Same as SavePromotionDto in the gateway. */
const MAX_TICKET_LIMIT = 100_000;
const DURATIONS: { label: MessageKey; hours: number }[] = [
  { label: "admin.promotions.duration.h2", hours: 2 },
  { label: "admin.promotions.duration.d1", hours: 24 },
  { label: "admin.promotions.duration.d3", hours: 72 },
  { label: "admin.promotions.duration.d7", hours: 168 },
];

interface Draft {
  kind: PromotionKind;
  name: string;
  description: string;
  discount: string;
  /** Empty = no limit. */
  maxTickets: string;
  startsAt: string;
  endsAt: string;
  selected: Set<number>;
}

function initialDraft(promotion: Promotion | null): Draft {
  if (promotion) {
    return {
      kind: promotion.kind,
      name: promotion.name,
      description: promotion.description,
      discount: String(promotion.discountPercent),
      maxTickets: promotion.maxTickets ? String(promotion.maxTickets) : "",
      startsAt: promotion.startsAt.slice(0, 16),
      endsAt: promotion.endsAt.slice(0, 16),
      selected: new Set(promotion.items.map((i) => i.ticketItemId)),
    };
  }
  // The next full hour, for two hours: a usual flash sale.
  const start = Math.ceil(Date.now() / HOUR) * HOUR;
  return {
    kind: "FLASH_SALE",
    name: "",
    description: "",
    discount: "20",
    maxTickets: "",
    startsAt: toVietnamLocal(start),
    endsAt: toVietnamLocal(start + 2 * HOUR),
    selected: new Set(),
  };
}

type Field = "name" | "discount" | "maxTickets" | "window" | "items";

export function PromotionEditor({ promotion: initial }: { promotion: Promotion | null }) {
  const router = useRouter();
  const { t } = useI18n();
  const [promotion, setPromotion] = useState(initial);
  const [draft, setDraft] = useState(() => initialDraft(initial));
  const [errors, setErrors] = useState<Partial<Record<Field, MessageKey>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "publish" | "withdraw" | "delete" | null>(null);
  const sellable = useApi<{ items: PromotionItem[] }>("/admin/promotions/sellable-items");

  // Trains that left since the promotion was saved are no longer sellable but still belong to it.
  const items = useMemo(() => {
    const byId = new Map<number, PromotionItem>();
    for (const item of [...(sellable.data?.items ?? []), ...(promotion?.items ?? [])]) {
      if (!byId.has(item.ticketItemId)) byId.set(item.ticketItemId, item);
    }
    return [...byId.values()].sort((a, b) => a.departureTime.localeCompare(b.departureTime) || a.ticketItemId - b.ticketItemId);
  }, [sellable.data, promotion]);

  const percent = Number(draft.discount) || 0;
  const ended = promotion !== null && promotionPhase(promotion) === "ended";
  const set = (changes: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setNotice(null);
  };

  const validate = (publishing: boolean) => {
    const found: Partial<Record<Field, MessageKey>> = {};
    const minimum = draft.kind === "FLASH_SALE" ? 1 : 0;
    if (!draft.name.trim()) found.name = "admin.promotions.errors.name";
    if (!Number.isInteger(Number(draft.discount)) || draft.discount === "" || percent < minimum || percent > MAX_DISCOUNT_PERCENT) {
      found.discount = draft.kind === "FLASH_SALE" ? "admin.promotions.errors.discount" : "admin.promotions.errors.discountOptional";
    }
    const limit = Number(draft.maxTickets);
    if (percent > 0 && draft.maxTickets !== "" && (!Number.isInteger(limit) || limit < 1 || limit > MAX_TICKET_LIMIT)) {
      found.maxTickets = "admin.promotions.errors.maxTickets";
    }
    if (!draft.startsAt || !draft.endsAt || draft.startsAt >= draft.endsAt) found.window = "admin.promotions.errors.window";
    else if (publishing && vietnamTime(draft.endsAt) <= Date.now()) found.window = "admin.promotions.errors.over";
    if (publishing && percent > 0 && draft.selected.size === 0) found.items = "admin.promotions.errors.items";
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const run = async (action: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(action);
    setFailure(null);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      setFailure(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const save = (publish: boolean) => {
    if (!validate(publish || Boolean(promotion?.published))) return;
    void run(publish ? "publish" : "save", async () => {
      const body = {
        kind: draft.kind,
        name: draft.name.trim(),
        description: draft.description.trim(),
        discountPercent: percent,
        maxTickets: percent > 0 ? Number(draft.maxTickets) : 0,
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        ticketItemIds: percent > 0 ? [...draft.selected] : [],
      };
      let saved = promotion
        ? await apiPut<Promotion>(`/admin/promotions/${promotion.id}`, body)
        : await apiPost<Promotion>("/admin/promotions", body);
      // Kept before publishing: if that fails, trying again must update this promotion, not create a second one.
      setPromotion(saved);
      if (publish) {
        saved = await apiPatch<Promotion>(`/admin/promotions/${saved.id}/published`, { published: true });
        setPromotion(saved);
      }
      setNotice(t(publish ? "admin.promotions.published" : "admin.promotions.saved"));
      if (!promotion) window.history.replaceState(null, "", `/admin/promotions/${saved.id}`);
    });
  };

  const withdraw = () => {
    if (!promotion || !window.confirm(t("admin.promotions.confirmWithdraw", { name: promotion.name }))) return;
    void run("withdraw", async () => {
      setPromotion(await apiPatch<Promotion>(`/admin/promotions/${promotion.id}/published`, { published: false }));
      setNotice(t("admin.promotions.withdrawn"));
    });
  };

  const remove = () => {
    if (!promotion || !window.confirm(t("admin.promotions.confirmDelete", { name: promotion.name }))) return;
    void run("delete", async () => {
      await apiDelete(`/admin/promotions/${promotion.id}`);
      router.push("/admin/promotions");
    });
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/admin/promotions" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        {t("admin.promotions.title")}
      </Link>
      <h1 className="mb-6 flex flex-wrap items-center gap-3 text-2xl font-semibold text-foreground">
        {promotion ? promotion.name : t("admin.promotions.create")}
        {promotion && <PhaseBadge promotion={promotion} />}
      </h1>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="flex flex-col gap-5"
      >
        <Card className="flex flex-col gap-5 p-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-foreground">{t("admin.promotions.fields.kind")}</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(["FLASH_SALE", "SPECIAL_EVENT"] as const).map((kind) => (
                <label
                  key={kind}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
                    draft.kind === kind ? "border-primary! bg-primary-light" : "border-border-strong! hover:bg-surface-hover",
                  )}
                >
                  <input
                    type="radio"
                    name="kind"
                    checked={draft.kind === kind}
                    onChange={() => set({ kind })}
                    className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
                  />
                  <span className="text-sm">
                    <span className="block font-medium text-foreground">{t(`admin.promotions.kind.${kind}`)}</span>
                    <span className="text-muted-foreground">{t(`admin.promotions.kindHint.${kind}`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <div>
              <Label htmlFor="promo-name" required>{t("admin.promotions.fields.name")}</Label>
              <Input
                id="promo-name"
                value={draft.name}
                maxLength={80}
                invalid={Boolean(errors.name)}
                onChange={(e) => set({ name: e.target.value })}
                placeholder={t("admin.promotions.namePlaceholder")}
              />
              <FieldError message={errors.name} />
            </div>
            <div>
              <Label htmlFor="promo-discount" required>{t("admin.promotions.fields.discountPercent")}</Label>
              <Input
                id="promo-discount"
                type="number"
                inputMode="numeric"
                min={draft.kind === "FLASH_SALE" ? 1 : 0}
                max={MAX_DISCOUNT_PERCENT}
                value={draft.discount}
                invalid={Boolean(errors.discount)}
                onChange={(e) => set({ discount: e.target.value })}
              />
              <FieldError message={errors.discount} />
            </div>
          </div>

          <div>
            <Label htmlFor="promo-description">{t("admin.promotions.fields.description")}</Label>
            <textarea
              id="promo-description"
              value={draft.description}
              maxLength={300}
              rows={2}
              onChange={(e) => set({ description: e.target.value })}
              placeholder={t("admin.promotions.descriptionPlaceholder")}
              className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="promo-start" required>{t("admin.promotions.fields.startsAt")}</Label>
                <Input id="promo-start" type="datetime-local" value={draft.startsAt} invalid={Boolean(errors.window)} onChange={(e) => set({ startsAt: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="promo-end" required>{t("admin.promotions.fields.endsAt")}</Label>
                <Input id="promo-end" type="datetime-local" value={draft.endsAt} min={draft.startsAt} invalid={Boolean(errors.window)} onChange={(e) => set({ endsAt: e.target.value })} />
              </div>
            </div>
            <FieldError message={errors.window} />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {t("admin.promotions.duration.label")}
              {DURATIONS.map(({ label, hours }) => (
                <button
                  key={hours}
                  type="button"
                  disabled={!draft.startsAt}
                  onClick={() => set({ endsAt: toVietnamLocal(vietnamTime(draft.startsAt) + hours * HOUR) })}
                  className="h-8 cursor-pointer rounded-md border border-border-strong px-2.5 text-foreground hover:bg-surface-hover disabled:opacity-50"
                >
                  {t(label)}
                </button>
              ))}
              <span className="text-xs">{t("admin.promotions.timezone")}</span>
            </div>
          </div>
        </Card>

        {percent > 0 && (
          <Card className="p-5">
            <Label htmlFor="promo-limit">{t("admin.promotions.fields.maxTickets")}</Label>
            <Input
              id="promo-limit"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_TICKET_LIMIT}
              value={draft.maxTickets}
              invalid={Boolean(errors.maxTickets)}
              onChange={(e) => set({ maxTickets: e.target.value })}
              placeholder={t("admin.promotions.limit.none")}
              aria-describedby="promo-limit-hint"
              className="sm:w-60"
            />
            <FieldError message={errors.maxTickets} />
            <p id="promo-limit-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("admin.promotions.limit.hint")}
            </p>
            {promotion && promotion.maxTickets > 0 && (
              <p className="mt-1.5 text-sm font-medium text-foreground">
                {t("admin.promotions.limit.sold", { sold: promotion.ticketsSold, max: promotion.maxTickets })}
              </p>
            )}
          </Card>
        )}

        {percent > 0 && (
          <ItemPicker
            items={items}
            loading={sellable.loading && !sellable.data}
            error={sellable.error}
            percent={Math.min(percent, MAX_DISCOUNT_PERCENT)}
            selected={draft.selected}
            invalid={errors.items}
            onChange={(selected) => set({ selected })}
          />
        )}

        <ErrorBanner message={failure} />
        <SuccessBanner message={notice} />

        <div className="flex flex-wrap items-center gap-3">
          {promotion?.published ? (
            <>
              <Button type="submit" loading={busy === "save"} disabled={busy !== null || ended}>
                {t("admin.promotions.save")}
              </Button>
              <Button type="button" variant="outline" onClick={withdraw} loading={busy === "withdraw"} disabled={busy !== null}>
                {t("admin.promotions.withdraw")}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" onClick={() => save(true)} loading={busy === "publish"} disabled={busy !== null}>
                {t("admin.promotions.saveAndPublish")}
              </Button>
              <Button type="submit" variant="outline" loading={busy === "save"} disabled={busy !== null}>
                {t("admin.promotions.saveDraft")}
              </Button>
              {promotion && (
                <Button type="button" variant="ghost" onClick={remove} loading={busy === "delete"} disabled={busy !== null} className="ml-auto text-danger">
                  {t("admin.promotions.delete")}
                </Button>
              )}
            </>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{t("admin.promotions.rules")}</p>
      </form>
    </div>
  );
}

function FieldError({ message }: { message?: MessageKey }) {
  const { t } = useI18n();
  return message ? (
    <p role="alert" className="mt-1.5 text-sm text-danger">
      {t(message)}
    </p>
  ) : null;
}

/** Seat classes grouped by trip; the filters narrow what is listed and what "select all" touches. */
function ItemPicker({
  items,
  loading,
  error,
  percent,
  selected,
  invalid,
  onChange,
}: {
  items: PromotionItem[];
  loading: boolean;
  error: string | null;
  percent: number;
  selected: Set<number>;
  invalid?: MessageKey;
  onChange: (next: Set<number>) => void;
}) {
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const [route, setRoute] = useState("");
  const [seatClass, setSeatClass] = useState("");

  const routeOf = (item: PromotionItem) => `${item.originCode}-${item.destinationCode}`;
  const routes = [...new Map(items.map((i) => [routeOf(i), `${i.originName} → ${i.destinationName}`]))];
  const seatClasses = [...new Set(items.map((i) => i.seatClass))];
  const visible = items.filter((i) => (!route || routeOf(i) === route) && (!seatClass || i.seatClass === seatClass));
  const trips = [...Map.groupBy(visible, (i) => i.tripId).values()];
  const allChosen = visible.length > 0 && visible.every((i) => selected.has(i.ticketItemId));

  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };

  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t("admin.promotions.items.title")}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
            {t("admin.promotions.items.selected", { count: selected.size })}
          </p>
          <FieldError message={invalid} />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="w-52">
            <Select aria-label={t("admin.promotions.items.route")} value={route} onChange={(e) => setRoute(e.target.value)}>
              <option value="">{t("admin.promotions.items.anyRoute")}</option>
              {routes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-52">
            <Select aria-label={t("admin.promotions.items.seatClass")} value={seatClass} onChange={(e) => setSeatClass(e.target.value)}>
              <option value="">{t("admin.promotions.items.anyClass")}</option>
              {seatClasses.map((name) => (
                <option key={name} value={name}>
                  {seatClassLabel(t, name)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {loading && <Skeleton className="m-5 h-40" />}
      {error && (
        <div className="p-5">
          <ErrorBanner message={error} />
        </div>
      )}
      {!loading && !error && trips.length === 0 && <p className="px-5 py-8 text-sm text-muted-foreground">{t("admin.promotions.items.empty")}</p>}

      {trips.length > 0 && (
        <>
          <label className="flex cursor-pointer items-center gap-3 border-b border-border bg-surface-muted px-5 py-2.5 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={allChosen}
              onChange={(e) => toggle(visible.map((i) => i.ticketItemId), e.target.checked)}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            {t("admin.promotions.items.all", { count: visible.length })}
          </label>
          <ul className="max-h-[32rem] divide-y divide-border overflow-y-auto">
            {trips.map((classes) => {
              const trip = classes[0];
              return (
                <li key={trip.tripId} className="grid grid-cols-1 gap-x-6 gap-y-2 px-5 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <div className="text-sm">
                    <p className="font-medium text-foreground">
                      {trip.trainName} · {trip.originName} → {trip.destinationName}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDate(trip.departureTime)}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    {classes.map((item) => (
                      <label key={item.ticketItemId} className="flex min-h-8 cursor-pointer flex-wrap items-center gap-x-3 text-sm">
                        <input
                          type="checkbox"
                          checked={selected.has(item.ticketItemId)}
                          onChange={(e) => toggle([item.ticketItemId], e.target.checked)}
                          className="h-4 w-4 accent-[var(--color-primary)]"
                        />
                        <span className="min-w-0 flex-1 text-foreground">{seatClassLabel(t, item.seatClass)}</span>
                        <span className="tabular-nums text-muted-foreground line-through">{formatVnd(item.regularPrice)}</span>
                        <span className="w-24 text-right font-semibold tabular-nums text-foreground">{formatVnd(salePrice(item.regularPrice, percent))}</span>
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
