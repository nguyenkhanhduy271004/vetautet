"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/components/ui/cn";
import { INTL_LOCALE } from "@/i18n/config";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { useFormat } from "@/i18n/use-format";
import type { DailySales } from "@/types/api";

type Metric = "revenue" | "ticketsSold" | "paidOrders";

const METRICS: { value: Metric; label: MessageKey }[] = [
  { value: "revenue", label: "admin.home.kpi.revenue" },
  { value: "ticketsSold", label: "admin.home.kpi.tickets" },
  { value: "paidOrders", label: "admin.home.kpi.paidOrders" },
];

/** One measure at a time, so there is never a second axis to misread. */
export function RevenueChart({ daily }: { daily: DailySales[] }) {
  const { t, locale } = useI18n();
  const { formatVnd } = useFormat();
  const [metric, setMetric] = useState<Metric>("revenue");

  const intl = INTL_LOCALE[locale];
  const number = new Intl.NumberFormat(intl);
  const compact = new Intl.NumberFormat(intl, { notation: "compact", maximumFractionDigits: 1 });
  const value = (n: number) => (metric === "revenue" ? formatVnd(n) : number.format(n));
  // Parsed from its parts: "yyyy-MM-dd" alone would be read as UTC and could slip a day.
  const day = (iso: string, options: Intl.DateTimeFormatOptions) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(intl, options);
  };
  const label = t(METRICS.find((m) => m.value === metric)!.label);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
        <h2 className="text-base font-semibold text-foreground">{t("admin.home.daily.title")}</h2>
        <div role="group" aria-label={t("admin.home.daily.metric")} className="flex rounded-lg border border-border-strong p-0.5">
          {METRICS.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={metric === m.value}
              onClick={() => setMetric(m.value)}
              className={cn(
                "h-8 cursor-pointer rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                metric === m.value ? "bg-surface-hover font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(m.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="h-72 px-2 pb-2 pt-4" role="img" aria-label={t("admin.home.daily.aria", { metric: label })}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ top: 8, right: 12, bottom: 0, left: 4 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={(iso: string) => day(iso, { day: "2-digit", month: "2-digit" })}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--border-strong)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(n: number) => compact.format(n)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={64}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-hover)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as DailySales | undefined) : undefined;
                if (!row) return null;
                return (
                  <div className="rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm shadow-[var(--shadow-card-hover)]">
                    <p className="text-muted-foreground">
                      {day(row.date, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}
                    </p>
                    <p className="mt-0.5 font-semibold tabular-nums text-foreground">{value(row[metric])}</p>
                  </div>
                );
              }}
            />
            <Bar dataKey={metric} fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="border-t border-border">
        <summary className="cursor-pointer px-5 py-3 text-sm text-muted-foreground hover:text-foreground">
          {t("admin.home.daily.asTable")}
        </summary>
        <div className="max-h-72 overflow-auto px-5 pb-4">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">{t("admin.home.daily.day")}</th>
                {METRICS.map((m) => (
                  <th key={m.value} className="py-2 text-right font-medium">
                    {t(m.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {daily.toReversed().map((row) => (
                <tr key={row.date}>
                  <td className="py-2">{day(row.date, { day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                  <td className="py-2 text-right">{formatVnd(row.revenue)}</td>
                  <td className="py-2 text-right">{number.format(row.ticketsSold)}</td>
                  <td className="py-2 text-right">{number.format(row.paidOrders)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
