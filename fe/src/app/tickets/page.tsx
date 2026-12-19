"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, PackageSearch, Search, Tag, Ticket, Zap } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { TicketDetail, TicketsResponse } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { SkeletonTicketGrid } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";

type FilterTab = "ALL" | "FLASH" | "AVAILABLE";

export default function TicketsPage() {
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const [tickets, setTickets] = useState<TicketDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");

  useEffect(() => {
    let cancelled = false;
    apiGet<TicketsResponse>("/tickets")
      .then((data) => {
        if (!cancelled) setTickets(data.tickets ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTickets = useMemo(() => {
    if (!tickets) return null;
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      const isFlash = t.priceFlash > 0 && t.priceFlash !== t.priceOriginal;
      if (filterTab === "FLASH" && !isFlash) return false;
      if (filterTab === "AVAILABLE" && (t.status === 0 || t.stockAvailable <= 0)) return false;
      if (q) {
        const text = `${t.name} ${t.description}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, query, filterTab]);

  return (
    <div className="flex flex-col">
      {/* Flash Sale Hero Header */}
      <section className="border-b border-border bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h1 className="text-2xl font-semibold sm:text-3xl">
              {t("tickets.list.title")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("tickets.list.subtitle")}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-lg border border-border-strong px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover sm:self-center"
          >
            {t("tickets.list.searchByStation")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        {/* Filter & Search Toolbar */}
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL", label: t("tickets.list.tabs.all") },
                { key: "FLASH", label: t("tickets.list.tabs.flash") },
                { key: "AVAILABLE", label: t("tickets.list.tabs.available") },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={cn(
                  "cursor-pointer rounded-lg px-3 h-9 text-sm font-medium transition-colors",
                  filterTab === tab.key
                    ? "bg-surface-hover text-foreground"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("tickets.list.searchPlaceholder")}
              className="pl-9"
            />
          </div>
        </div>

        <ErrorBanner message={error} />
        {!filteredTickets && !error && <SkeletonTicketGrid />}

        {filteredTickets && filteredTickets.length === 0 && (
          <EmptyState
            icon={PackageSearch}
            title={t("tickets.list.emptyTitle")}
            description={t("tickets.list.emptyDescription")}
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTickets?.map((ticket) => {
            const isFlash =
              ticket.priceFlash > 0 && ticket.priceFlash !== ticket.priceOriginal;
            const discountPct =
              isFlash && ticket.priceOriginal > 0
                ? Math.round((1 - ticket.priceFlash / ticket.priceOriginal) * 100)
                : 0;
            const stockRatio =
              ticket.stockInitial > 0
                ? Math.max(0, Math.min(1, ticket.stockAvailable / ticket.stockInitial))
                : 0;
            const soldOut = ticket.stockAvailable <= 0 || ticket.status === 0;

            return (
              <Link
                key={ticket.id}
                href={`/tickets/${ticket.id}`}
                className="group flex flex-col rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] transition-colors duration-200 hover:border-border-strong"
              >
                <div className="mb-2.5 flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                    <Ticket className="h-3.5 w-3.5" />
                    {t("tickets.list.code", { id: ticket.id })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {discountPct > 0 && <Badge variant="accent">-{discountPct}%</Badge>}
                    <Badge variant={ticket.status !== 0 ? "success" : "neutral"}>
                      {ticket.status !== 0 ? t("tickets.status.onSale") : t("tickets.status.paused")}
                    </Badge>
                  </div>
                </div>

                <h2 className="text-base font-semibold text-foreground">
                  {ticket.name}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {ticket.description}
                </p>

                {isFlash && (
                  <Badge variant="warning" className="mt-3 w-fit">
                    <Zap className="h-3 w-3" />
                    {t("tickets.list.flashLimited")}
                  </Badge>
                )}

                <div className="mt-auto pt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t("tickets.list.stockLabel")}</span>
                    <span className="font-semibold text-foreground">
                      {t("tickets.list.stockRemaining", {
                        available: ticket.stockAvailable,
                        initial: ticket.stockInitial,
                      })}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
                    <div
                      className={cn(
                        "h-full rounded-full transition-colors",
                        soldOut ? "bg-muted-foreground/40" : isFlash ? "bg-foreground/70" : "bg-foreground/40",
                      )}
                      style={{ width: `${stockRatio * 100}%` }}
                    />
                  </div>

                  <div className="mt-4 flex items-end justify-between border-t border-border/70 pt-3.5">
                    <div className="flex items-baseline gap-1.5">
                      <Tag className="mb-1 h-4 w-4 text-muted-foreground" />
                      {isFlash ? (
                        <div className="flex flex-col">
                          <span className="text-xs text-muted-foreground line-through tabular-nums">
                            {formatVnd(ticket.priceOriginal)}
                          </span>
                          <span className="text-xl font-medium tabular-nums text-foreground">
                            {formatVnd(ticket.priceFlash)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xl font-medium tabular-nums text-foreground">
                          {formatVnd(ticket.priceOriginal)}
                        </span>
                      )}
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                        soldOut
                          ? "bg-surface-muted text-muted-foreground"
                          : "bg-accent text-white group-hover:bg-accent-hover",
                      )}
                    >
                      {soldOut ? t("tickets.list.viewDetail") : t("tickets.list.bookNow")}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>

                {(ticket.saleStartTime || ticket.saleEndTime) && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    {formatDate(ticket.saleStartTime)} &rarr; {formatDate(ticket.saleEndTime)}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
