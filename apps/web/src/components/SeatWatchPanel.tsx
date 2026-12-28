"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { apiDelete, apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { SeatWatch, TripSearchResult } from "@/types/api";
import { useI18n } from "@/i18n/i18n-provider";
import { ErrorBanner } from "@/components/ErrorBanner";
import { seatClassLabel } from "@/components/SeatMap";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";

const MAX_SEATS = 5;

/** For the sold-out classes of a trip: an email as soon as seats free up. Nothing when all classes have seats. */
export function SeatWatchPanel({ trip }: { trip: TripSearchResult }) {
  const { t } = useI18n();
  const [watches, setWatches] = useState<SeatWatch[] | null>(null);
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const soldOut = trip.seatClasses.filter((sc) => sc.stockAvailable <= 0);
  const visible = soldOut.length > 0;

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    apiGet<SeatWatch[]>("/users/me/seat-watches")
      .then((list) => !cancelled && setWatches(list))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const run = async (request: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await request();
      setWatches(await apiGet<SeatWatch[]>("/users/me/seat-watches"));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface-muted p-4" aria-label={t("booking.watch.title")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-md">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <BellRing className="h-4 w-4 text-muted-foreground" />
            {t("booking.watch.title")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("booking.watch.hint")}</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-foreground">
          <label htmlFor="watch-seats">{t("booking.watch.seats")}</label>
          <div className="w-20">
            <Select id="watch-seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
              {Array.from({ length: MAX_SEATS }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
      <ErrorBanner message={error} />
      <ul className="flex flex-col gap-2">
        {soldOut.map((sc) => {
          const watching = watches?.some((w) => Number(w.ticketItemId) === Number(sc.ticketItemId));
          return (
            <li key={sc.ticketItemId} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-foreground">
                {seatClassLabel(t, sc.seatClass)}
                {watching && <span className="ml-2 text-xs text-success">{t("booking.watch.watching")}</span>}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !watches}
                onClick={() =>
                  run(() =>
                    watching
                      ? apiDelete(`/users/me/seat-watches/${sc.ticketItemId}`)
                      : apiPost("/users/me/seat-watches", {
                          tripId: Number(trip.tripId),
                          ticketItemId: Number(sc.ticketItemId),
                          quantity: seats,
                        }),
                  )
                }
              >
                {t(watching ? "booking.watch.stop" : "booking.watch.start")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
