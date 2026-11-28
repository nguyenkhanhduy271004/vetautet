"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, PackageSearch, Tag, Zap } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { TicketDetail, TicketsResponse } from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { SkeletonTicketGrid } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";

export default function TicketsPage() {
  const [tickets, setTickets] = useState<TicketDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Tickets</h1>
        <p className="text-sm text-muted-foreground">
          Browse available train tickets and flash sales.
        </p>
      </div>
      <ErrorBanner message={error} />
      {!tickets && !error && <SkeletonTicketGrid />}
      {tickets && tickets.length === 0 && (
        <EmptyState
          icon={PackageSearch}
          title="No tickets available right now"
          description="Check back later for new flash sales."
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tickets?.map((ticket) => {
          const isFlash =
            ticket.priceFlash > 0 && ticket.priceFlash !== ticket.priceOriginal;
          const stockRatio =
            ticket.stockInitial > 0
              ? Math.max(0, Math.min(1, ticket.stockAvailable / ticket.stockInitial))
              : 0;
          return (
            <Link
              key={ticket.id}
              href={`/tickets/${ticket.id}`}
              className="group flex flex-col rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <h2 className="font-semibold text-foreground">{ticket.name}</h2>
                <Badge variant={ticket.status !== 0 ? "success" : "neutral"}>
                  {ticket.status !== 0 ? "On sale" : "Inactive"}
                </Badge>
              </div>
              <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
                {ticket.description}
              </p>

              {isFlash && (
                <Badge variant="warning" className="mb-2 w-fit">
                  <Zap className="h-3 w-3" />
                  Flash sale
                </Badge>
              )}

              <div className="mt-auto">
                <div className="flex items-end justify-between">
                  <div className="flex items-baseline gap-2">
                    <Tag className="mb-0.5 h-4 w-4 text-muted-foreground" />
                    {isFlash ? (
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-danger">
                          {formatVnd(ticket.priceFlash)}
                        </span>
                        <span className="text-sm text-muted-foreground line-through">
                          {formatVnd(ticket.priceOriginal)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xl font-bold text-foreground">
                        {formatVnd(ticket.priceOriginal)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Stock</span>
                    <span>
                      {ticket.stockAvailable} / {ticket.stockInitial} left
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${stockRatio * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {(ticket.saleStartTime || ticket.saleEndTime) && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDate(ticket.saleStartTime)} &rarr; {formatDate(ticket.saleEndTime)}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
