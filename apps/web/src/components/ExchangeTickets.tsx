"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import { isoDay } from "@/lib/date-range";
import { openTickets } from "@/lib/fares";
import { generateUuid } from "@/lib/uuid";
import type { ExchangeQuote, OrderDetail, PlaceOrderResponse, TripSearchResponse, TripSearchResult } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { useI18n } from "@/i18n/i18n-provider";
import { DateField } from "@/components/DateField";
import { ErrorBanner } from "@/components/ErrorBanner";
import { seatClassLabel } from "@/components/SeatMap";
import { TicketPicker } from "@/components/TicketPicker";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/components/ui/cn";

/** Moves tickets to another train on the same route. The result is a new order that the customer pays like any other. */
export function ExchangeTickets({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const { t } = useI18n();
  const { formatTime, formatVnd } = useFormat();
  const tickets = openTickets(order);
  const { departureStation: origin = "", arrivalStation: destination = "" } = tickets[0]?.ticket ?? {};

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [date, setDate] = useState("");
  const [trips, setTrips] = useState<{ date: string; list: TripSearchResult[] } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [quote, setQuote] = useState<ExchangeQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One per choice, so a repeated click cannot create a second order.
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    if (!open || !date) return;
    let cancelled = false;
    const query = new URLSearchParams({ origin, destination, date, limit: "50" });
    apiGet<TripSearchResponse>(`/trips/search?${query}`)
      .then((r) => !cancelled && setTrips({ date, list: r.trips ?? [] }))
      .catch((err) => !cancelled && setError(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [open, date, origin, destination]);

  const reset = () => {
    setTarget(null);
    setQuote(null);
    setError(null);
  };
  const choose = async (ticketItemId: string) => {
    reset();
    setTarget(ticketItemId);
    setBusy(true);
    try {
      const query = new URLSearchParams({ tickets: selected.join(","), ticketItemId });
      const result = await apiGet<ExchangeQuote>(`/orders/${order.orderNumber}/exchange?${query}`);
      if (result.accepted) {
        setIdempotencyKey(generateUuid());
        setQuote(result);
      } else setError(result.message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const confirm = async (total: string) => {
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<PlaceOrderResponse>(`/orders/${order.orderNumber}/exchange`, {
        tickets: selected,
        ticketItemId: Number(target),
        expectedTotal: Math.round(Number(total)),
        idempotencyKey,
      });
      if (result.accepted) return router.push(`/checkout/${result.orderNumber}`);
      setQuote(null);
      setError(result.message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (tickets.length === 0 || !origin || !destination) return null;
  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => {
          setSelected(tickets.map(({ position }) => position));
          setOpen(true);
        }}
      >
        {t("checkout.exchange.start")}
      </Button>
    );
  }

  const loaded = trips?.date === date ? trips.list : null;
  const options = (loaded ?? []).flatMap((trip) =>
    trip.seatClasses
      .filter((sc) => sc.stockAvailable >= Math.max(1, selected.length) && String(sc.ticketItemId) !== String(order.ticketItemId))
      .map((sc) => ({ trip, sc })),
  );
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4 text-sm">
      <div>
        <p className="font-semibold text-foreground">{t("checkout.exchange.title")}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("checkout.exchange.rules")}</p>
      </div>
      <TicketPicker
        tickets={tickets}
        selected={selected}
        disabled={busy}
        onChange={(positions) => {
          setSelected(positions);
          reset();
        }}
      />
      <div>
        <Label htmlFor="exchange-date">{t("checkout.exchange.date")}</Label>
        <DateField
          id="exchange-date"
          min={isoDay(new Date())}
          value={date}
          origin={origin}
          destination={destination}
          placeholder={t("common.validation.select")}
          onChange={(value) => {
            setDate(value);
            reset();
          }}
        />
      </div>

      {date && selected.length > 0 && !loaded && !error && <Skeleton className="h-24 rounded-lg" />}
      {date && loaded && options.length === 0 && <p className="text-muted-foreground">{t("checkout.exchange.noTrips")}</p>}
      {selected.length > 0 && options.length > 0 && (
        <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
          {options.map(({ trip, sc }) => {
            const id = String(sc.ticketItemId);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={target === id}
                  disabled={busy}
                  onClick={() => choose(id)}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border bg-surface px-3 py-2 text-left hover:bg-surface-hover disabled:cursor-wait",
                    target === id ? "border-primary" : "border-border",
                  )}
                >
                  <span>
                    <span className="block font-medium text-foreground">
                      {trip.trainName}, {formatTime(trip.departureTime)}
                    </span>
                    <span className="text-xs text-muted-foreground">{seatClassLabel(t, sc.seatClass)}</span>
                  </span>
                  <span className="tabular-nums text-foreground">{formatVnd(sc.priceFlash || sc.priceOriginal)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ErrorBanner message={error} />
      {quote && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("checkout.exchange.fee")}</span>
            <span className="tabular-nums">{formatVnd(quote.feeAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("checkout.exchange.difference")}</span>
            <span className="tabular-nums">{formatVnd(Math.max(0, Number(quote.difference)))}</span>
          </div>
          <div className="flex justify-between font-semibold text-foreground">
            <span>{t("checkout.exchange.total")}</span>
            <span className="tabular-nums">{formatVnd(quote.total)}</span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {Number(quote.difference) < 0 && `${t("checkout.exchange.cheaper")} `}
            {t("checkout.exchange.pending")}
          </p>
        </div>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => setOpen(false)}>
          {t("checkout.returnTicket.keep")}
        </Button>
        <Button type="button" className="flex-1" loading={busy} disabled={!quote} onClick={() => quote && confirm(quote.total)}>
          {t("checkout.exchange.confirm")}
        </Button>
      </div>
    </div>
  );
}
