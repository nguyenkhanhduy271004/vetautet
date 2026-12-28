"use client";

import Link from "next/link";
import { ArrowRight, Clock, TrainFront } from "lucide-react";
import type { TripSearchResult } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import { seatClassLabel } from "@/components/SeatMap";

export function TripResultCard({
  trip,
  origin,
  destination,
  date,
  carry = {},
}: {
  trip: TripSearchResult;
  origin: string;
  destination: string;
  date: string;
  /** More for the booking page, e.g. the return date of a round trip. */
  carry?: Record<string, string>;
}) {
  const { t } = useI18n();
  const { formatDayMonth, formatDuration, formatTime, formatVnd } = useFormat();
  const baseParams = new URLSearchParams({ origin, destination, date, ...carry });
  const depDay = formatDayMonth(trip.departureTime);
  const arrDay = formatDayMonth(trip.arrivalTime);
  const midnight = (iso: string) => new Date(iso).setHours(0, 0, 0, 0);
  const daysLater = Math.round((midnight(trip.arrivalTime) - midnight(trip.departureTime)) / 86_400_000);

  const totalSeatsLeft = (trip.seatClasses ?? []).reduce(
    (sum, sc) => sum + Math.max(0, sc.stockAvailable),
    0,
  );
  const promotionName = (trip.seatClasses ?? []).find((sc) => sc.promotionName && sc.stockAvailable > 0)?.promotionName;

  // TODO(backend): TripSearchResult currently lacks train operator logo, carriage amenities
  // (AC, Wi-Fi, power outlets, dining car), and intermediate station stops.
  return (
    <Card className="overflow-hidden transition-colors duration-200 hover:border-border-strong">
      <div className="flex flex-col lg:flex-row">
        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border-strong px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                {trip.trainName}
              </span>
              {promotionName && <Badge variant="accent">{promotionName}</Badge>}
              {totalSeatsLeft > 0 && totalSeatsLeft <= 10 && (
                <Badge variant="danger">{t("trips.card.onlyLeft", { count: totalSeatsLeft })}</Badge>
              )}
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {t("trips.card.seatClassesOnSale", { count: trip.seatClasses?.length ?? 0 })}
            </span>
          </div>

          {/* Route timeline */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg bg-surface-muted px-3.5 py-3 border border-border/70">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                  {formatTime(trip.departureTime)}
                </span>
                <span className="text-xs font-medium text-muted-foreground">{depDay}</span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{trip.originName}</p>
              <span className="font-mono text-xs text-muted-foreground">{t("trips.card.station", { code: trip.originCode })}</span>
            </div>

            <div className="flex flex-col items-center px-2 text-center">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                <Clock className="h-3.5 w-3.5" />
                {formatDuration(trip.departureTime, trip.arrivalTime)}
              </span>
              <div className="my-1.5 flex w-20 items-center sm:w-28">
                <span className="h-2 w-2 rounded-full border-2 border-primary bg-surface" />
                <span className="h-0.5 flex-1 bg-border-strong" />
                <TrainFront className="mx-1 h-3.5 w-3.5 text-muted-foreground" />
                <span className="h-0.5 flex-1 bg-border-strong" />
                <span className="h-2 w-2 rounded-full bg-accent" />
              </div>
              <span className="text-xs text-muted-foreground">{t("trips.card.direct")}</span>
            </div>

            <div className="text-right">
              <div className="flex items-baseline justify-end gap-1.5">
                <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                  {formatTime(trip.arrivalTime)}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {arrDay}
                  {daysLater > 0 && (
                    <span className="ml-1 text-xs text-muted-foreground">
                      {t("trips.card.nextDay", { count: daysLater })}
                    </span>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{trip.destinationName}</p>
              <span className="font-mono text-xs text-muted-foreground">
                {t("trips.card.station", { code: trip.destinationCode })}
              </span>
            </div>
          </div>

          {/* Seat classes preview */}
          {trip.seatClasses && trip.seatClasses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {trip.seatClasses.map((sc) => {
                const isFlash = sc.priceFlash > 0 && sc.priceFlash !== sc.priceOriginal;
                const price = isFlash ? sc.priceFlash : sc.priceOriginal;
                const soldOut = sc.stockAvailable <= 0;
                const scParams = new URLSearchParams(baseParams);
                scParams.set("ticketItemId", String(sc.ticketItemId));

                return (
                  <Link
                    key={String(sc.ticketItemId)}
                    href={soldOut ? "#" : `/trips/${trip.tripId}?${scParams.toString()}`}
                    aria-disabled={soldOut}
                    className={cn(
                      "flex flex-col rounded-lg border px-3 py-1.5 text-xs transition-colors",
                      soldOut
                        ? "pointer-events-none border-border bg-surface-muted opacity-50"
                        : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
                    )}
                  >
                    <span className="font-semibold text-foreground">{seatClassLabel(t, sc.seatClass)}</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className={cn("font-medium tabular-nums", sc.promotionName ? "text-accent" : "text-foreground")}>
                        {formatVnd(price)}
                      </span>
                      <span
                        className={cn(
                          "text-xs",
                          soldOut
                            ? "text-danger"
                            : sc.stockAvailable <= 5
                              ? "font-semibold text-warning"
                              : "text-muted-foreground",
                        )}
                      >
                        {soldOut ? t("trips.card.soldOut") : t("trips.card.left", { count: sc.stockAvailable })}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Price & CTA column */}
        <div className="flex flex-row items-center justify-between gap-4 border-t border-border bg-surface-muted/70 px-4 py-4 lg:w-52 lg:flex-col lg:items-end lg:justify-center lg:border-l lg:border-t-0 lg:px-5">
          <div className="lg:text-right">
            <p className="text-xs font-medium text-muted-foreground">{t("trips.card.priceFrom")}</p>
            <p className="mt-0.5 text-2xl font-medium tabular-nums text-foreground">
              {formatVnd(trip.lowestPrice)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("trips.card.perPassenger")}</p>
          </div>
          <Link
            href={`/trips/${trip.tripId}?${baseParams.toString()}`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover lg:w-full"
          >
            {t("trips.card.select")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
