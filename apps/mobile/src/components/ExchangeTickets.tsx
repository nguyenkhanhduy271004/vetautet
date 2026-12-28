import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useI18n } from "@/context/i18n";
import { api, errorMessage, qs } from "@/lib/api";
import { openTickets } from "@/lib/fares";
import { effectivePrice, formatLongDay, formatTime, formatVnd, seatClassName, todayIso } from "@/lib/format";
import { colors, radius } from "@/lib/theme";
import type { ExchangeQuote, OrderDetail, PlaceOrderResponse, TripSearchResponse, TripSearchResult } from "@/lib/types";
import { uuid } from "@/lib/uuid";
import { DatePicker } from "./DatePicker";
import { TicketPicker } from "./TicketPicker";
import { Banner, Button, Card, Line, Row, Text } from "./ui";

/** Moves tickets to another train on the same route. The result is a new order that the customer pays like any other. */
export function ExchangeTickets({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const tickets = openTickets(order);
  const { departureStation: origin = "", arrivalStation: destination = "" } = tickets[0]?.ticket ?? {};
  const path = `/orders/${encodeURIComponent(order.orderNumber)}/exchange`;

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState("");
  const [trips, setTrips] = useState<{ date: string; list: TripSearchResult[] } | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  /** The key goes with the quote, so a repeated tap cannot create a second order. */
  const [quote, setQuote] = useState<(ExchangeQuote & { key: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    api
      .get<TripSearchResponse>(`/trips/search${qs({ origin, destination, date, limit: 50 })}`)
      .then((r) => !cancelled && setTrips({ date, list: r.trips ?? [] }))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [date, origin, destination]);

  const reset = () => {
    setTarget(null);
    setQuote(null);
    setError(null);
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const choose = (ticketItemId: number) => {
    reset();
    setTarget(ticketItemId);
    void run(async () => {
      const q = await api.get<ExchangeQuote>(`${path}${qs({ tickets: selected.join(","), ticketItemId })}`);
      if (q.accepted) setQuote({ ...q, key: uuid() });
      else setError(q.message);
    });
  };

  const confirm = (q: ExchangeQuote & { key: string }) =>
    run(async () => {
      const r = await api.post<PlaceOrderResponse>(path, {
        tickets: selected,
        ticketItemId: target,
        expectedTotal: Math.round(Number(q.total)),
        idempotencyKey: q.key,
      });
      if (r.accepted) return router.push({ pathname: "/checkout/[orderNumber]", params: { orderNumber: r.orderNumber } });
      setQuote(null);
      setError(r.message);
    });

  if (!tickets.length || !origin || !destination) return null;
  if (!open)
    return (
      <Button
        kind="secondary"
        title={t("exchange.start")}
        onPress={() => {
          setSelected(tickets.map((x) => x.position));
          setOpen(true);
        }}
      />
    );

  const loaded = trips?.date === date ? trips.list : null;
  const options = (loaded ?? []).flatMap((trip) =>
    trip.seatClasses
      .filter((sc) => sc.stockAvailable >= Math.max(1, selected.length) && String(sc.ticketItemId) !== String(order.ticketItemId))
      .map((sc) => ({ trip, sc, id: Number(sc.ticketItemId) })),
  );
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Text v="bodyStrong">{t("exchange.start")}</Text>
        <Text v="small" color={colors.text2}>
          {t("exchange.rules")}
        </Text>
      </View>
      <TicketPicker
        tickets={tickets}
        selected={selected}
        disabled={busy}
        onChange={(positions) => {
          setSelected(positions);
          reset();
        }}
      />
      <Button
        small
        kind="secondary"
        icon="calendar-outline"
        title={date ? t("exchange.dateIs", { day: formatLongDay(date) }) : t("exchange.date")}
        disabled={busy}
        onPress={() => setPicking(true)}
      />
      {date && !loaded && !error ? <ActivityIndicator color={colors.navy} /> : null}
      {loaded && !options.length ? (
        <Text v="small" color={colors.text2}>
          {t("exchange.noTrips")}
        </Text>
      ) : null}
      {selected.length
        ? options.map(({ trip, sc, id }) => (
            <Pressable
              key={id}
              disabled={busy}
              onPress={() => choose(id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: target === id, disabled: busy }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                padding: 12,
                borderRadius: radius.md,
                borderWidth: target === id ? 1.5 : 1,
                borderColor: target === id ? colors.navy : colors.border,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text v="smallStrong">
                  {trip.trainName}, {formatTime(trip.departureTime)}
                </Text>
                <Text v="caption" color={colors.text2}>
                  {seatClassName(sc.seatClass)}
                </Text>
              </View>
              <Text v="smallStrong">{formatVnd(effectivePrice(sc))}</Text>
            </Pressable>
          ))
        : null}
      {error ? <Banner message={error} /> : null}
      {quote ? (
        <>
          <Line k={t("exchange.fee")} v={formatVnd(quote.feeAmount)} />
          <Line k={t("exchange.difference")} v={formatVnd(Math.max(0, Number(quote.difference)))} />
          <Line k={t("exchange.total")} v={formatVnd(quote.total)} strong />
          <Text v="caption" color={colors.text2}>
            {Number(quote.difference) < 0 ? `${t("exchange.cheaper")} ` : ""}
            {t("exchange.pending")}
          </Text>
        </>
      ) : null}
      <Row gap={10}>
        <Button small kind="secondary" title={t("common.cancel")} style={{ flex: 1 }} disabled={busy} onPress={() => setOpen(false)} />
        <Button small kind="navy" title={t("exchange.confirm")} style={{ flex: 1.6 }} loading={busy} disabled={!quote} onPress={() => quote && void confirm(quote)} />
      </Row>
      {picking ? (
        <DatePicker
          value={date || todayIso()}
          origin={origin}
          destination={destination}
          onSelect={(day) => {
            setDate(day);
            reset();
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </Card>
  );
}
