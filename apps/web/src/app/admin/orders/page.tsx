"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReceiptText, Search } from "lucide-react";
import { AdminHeader } from "@/components/AdminHeader";
import { OrderTable } from "@/components/admin/OrderTable";
import { ErrorBanner } from "@/components/ErrorBanner";
import { statusLabel } from "@/components/PaymentDeliverySelector";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/hooks/use-api";
import { INTL_LOCALE } from "@/i18n/config";
import { useI18n } from "@/i18n/i18n-provider";
import { isoDay } from "@/lib/date-range";
import type { AdminOrdersResponse } from "@/types/api";

const STATUSES = ["CREATED", "PAYMENT_PROCESSING", "PAID", "INVENTORY_CONFIRMED", "SHIPPING_ARRANGED", "COMPLETED", "CANCELLED", "EXPIRED", "FAILED"];
const PAGE_SIZE = 20;

export default function AdminOrdersPage() {
  return (
    <Suspense>
      <Orders />
    </Suspense>
  );
}

/** Every filter lives in the URL, so a search can be shared, bookmarked and reached from the dashboard. */
function Orders() {
  const router = useRouter();
  const params = useSearchParams();
  const { t, locale } = useI18n();
  const [today] = useState(() => isoDay(new Date()));

  const q = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const attention = params.get("attention") === "1";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filtered = Boolean(q || status || attention || from || to);

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  if (attention) query.set("attention", "true");
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const { data, error, loading } = useApi<AdminOrdersResponse>(`/admin/orders?${query}`);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.replace(`/admin/orders?${next}`, { scroll: false });
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader title={t("admin.orders.title")} description={t("admin.orders.description")} />

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 lg:flex-row lg:items-end">
        {/* Keyed by the URL so going back restores the text that was searched. */}
        <form
          key={q}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() });
          }}
          className="flex flex-1 items-end gap-2"
        >
          <div className="flex-1">
            <Label htmlFor="order-search">{t("admin.orders.search")}</Label>
            <Input id="order-search" name="q" type="search" defaultValue={q} maxLength={100} placeholder={t("admin.orders.searchPlaceholder")} />
          </div>
          <Button type="submit" variant="outline" aria-label={t("admin.orders.search")}>
            <Search className="h-4 w-4" />
          </Button>
        </form>
        <div className="lg:w-48">
          <Label htmlFor="order-status">{t("admin.orders.columns.status")}</Label>
          <Select id="order-status" value={status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">{t("admin.orders.anyStatus")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(t, s)}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="order-from">{t("admin.home.range.from")}</Label>
            <Input id="order-from" type="date" value={from} max={to || today} onChange={(e) => update({ from: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="order-to">{t("admin.home.range.to")}</Label>
            <Input id="order-to" type="date" value={to} min={from} max={today} onChange={(e) => update({ to: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-3 text-sm">
        <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
          <input
            type="checkbox"
            checked={attention}
            onChange={(e) => update({ attention: e.target.checked ? "1" : "" })}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          {t("admin.orders.attentionOnly")}
        </label>
        <div className="flex items-center gap-3 text-muted-foreground">
          {data && <span aria-live="polite">{t("admin.orders.total", { count: new Intl.NumberFormat(INTL_LOCALE[locale]).format(data.total) })}</span>}
          {filtered && (
            <button type="button" onClick={() => router.replace("/admin/orders")} className="cursor-pointer font-medium text-primary hover:underline">
              {t("admin.orders.clear")}
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} />

      {!data && loading && <Skeleton className="h-96 rounded-xl" />}
      {data && !error && (
        <div className={loading ? "opacity-60 transition-opacity" : undefined} aria-busy={loading}>
          {data.orders.length === 0 ? (
            <EmptyState icon={ReceiptText} title={t("admin.orders.empty")} description={t("admin.orders.emptyHint")} />
          ) : (
            <OrderTable orders={data.orders} />
          )}
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-3 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => update({ page: page > 2 ? String(page - 1) : "" })}>
                {t("admin.orders.previous")}
              </Button>
              <span className="tabular-nums text-muted-foreground">{t("admin.orders.page", { page, pages })}</span>
              {/* The back end stops at 10,000 rows deep: past that, narrowing the search is the way. */}
              <Button variant="outline" size="sm" disabled={page >= pages || page * PAGE_SIZE > 10_000 || loading} onClick={() => update({ page: String(page + 1) })}>
                {t("admin.orders.next")}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
