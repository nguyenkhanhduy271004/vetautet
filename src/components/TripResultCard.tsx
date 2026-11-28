import Link from "next/link";
import { ArrowRight, Clock, TrainFront, Zap } from "lucide-react";
import type { TripSearchResult } from "@/types/api";
import { formatDayMonth, formatDuration, formatTime, formatVnd } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";

export function TripResultCard({
  trip,
  origin,
  destination,
  date,
}: {
  trip: TripSearchResult;
  origin: string;
  destination: string;
  date: string;
}) {
  const baseParams = new URLSearchParams({ origin, destination, date });
  const depDay = formatDayMonth(trip.departureTime);
  const arrDay = formatDayMonth(trip.arrivalTime);
  const overnight = depDay !== arrDay;

  const totalSeatsLeft = (trip.seatClasses ?? []).reduce(
    (sum, sc) => sum + Math.max(0, sc.stockAvailable),
    0,
  );
  const hasFlashDeal = (trip.seatClasses ?? []).some(
    (sc) => sc.priceFlash > 0 && sc.priceFlash !== sc.priceOriginal,
  );

  // TODO(backend): TripSearchResult currently lacks train operator logo, carriage amenities
  // (AC, Wi-Fi, power outlets, dining car), and intermediate station stops.
  return (
    <Card className="overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-[var(--shadow-card-hover)]">
      <div className="flex flex-col lg:flex-row">
        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-navy px-2.5 py-1 font-mono text-xs font-bold tracking-wide text-white">
                <TrainFront className="h-3.5 w-3.5 text-accent" />
                {trip.trainName}
              </span>
              {hasFlashDeal && (
                <Badge variant="accent">
                  <Zap className="h-3 w-3" />
                  Giá Flash Sale
                </Badge>
              )}
              {totalSeatsLeft > 0 && totalSeatsLeft <= 10 && (
                <Badge variant="danger">Chỉ còn {totalSeatsLeft} chỗ</Badge>
              )}
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {trip.seatClasses?.length ?? 0} hạng chỗ mở bán
            </span>
          </div>

          {/* Route timeline */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg bg-surface-muted px-3.5 py-3 border border-border/70">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {formatTime(trip.departureTime)}
                </span>
                <span className="text-xs font-medium text-muted-foreground">{depDay}</span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{trip.originName}</p>
              <span className="font-mono text-xs text-muted-foreground">Ga {trip.originCode}</span>
            </div>

            <div className="flex flex-col items-center px-2 text-center">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                <Clock className="h-3.5 w-3.5" />
                {formatDuration(trip.departureTime, trip.arrivalTime)}
              </span>
              <div className="my-1.5 flex w-20 items-center sm:w-28">
                <span className="h-2 w-2 rounded-full border-2 border-primary bg-surface" />
                <span className="h-0.5 flex-1 bg-border-strong" />
                <TrainFront className="mx-1 h-3.5 w-3.5 text-primary" />
                <span className="h-0.5 flex-1 bg-border-strong" />
                <span className="h-2 w-2 rounded-full bg-accent" />
              </div>
              <span className="text-[11px] text-muted-foreground">Chạy thẳng</span>
            </div>

            <div className="text-right">
              <div className="flex items-baseline justify-end gap-1.5">
                <span className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {formatTime(trip.arrivalTime)}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {arrDay}
                  {overnight && (
                    <span className="ml-1 rounded bg-warning-light px-1 py-0.5 text-[10px] font-bold text-warning">
                      +1 ngày
                    </span>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{trip.destinationName}</p>
              <span className="font-mono text-xs text-muted-foreground">
                Ga {trip.destinationCode}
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
                        : "border-border bg-surface hover:border-primary hover:bg-primary-light/50",
                    )}
                  >
                    <span className="font-semibold text-foreground">{sc.seatClass}</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono font-bold tabular-nums text-accent-hover">
                        {formatVnd(price)}
                      </span>
                      <span
                        className={cn(
                          "text-[11px]",
                          soldOut
                            ? "text-danger"
                            : sc.stockAvailable <= 5
                              ? "font-semibold text-warning"
                              : "text-muted-foreground",
                        )}
                      >
                        {soldOut ? "Hết chỗ" : `Còn ${sc.stockAvailable}`}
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
            <p className="text-xs font-medium text-muted-foreground">Giá vé chỉ từ</p>
            <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-accent-hover">
              {formatVnd(trip.lowestPrice)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">/ hành khách</p>
          </div>
          <Link
            href={`/trips/${trip.tripId}?${baseParams.toString()}`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-accent-hover lg:w-full"
          >
            Chọn chuyến
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
