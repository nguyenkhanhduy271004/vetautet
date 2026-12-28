import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { api, errorMessage } from "@/lib/api";
import { replacedBy, returnedByCustomer, ticketState } from "@/lib/fares";
import { addDays, formatCountdown, formatDateTime, formatVnd, seatClassName, todayIso } from "@/lib/format";
import { holdDeadlineMs, isAwaitingPayment, isCompleted, isFailed, isTerminal, PAYMENT_METHODS, paymentLabel, statusBadge } from "@/lib/orders";
import { checkoutUrl, openPaymentPage } from "@/lib/payment-page";
import { colors, radius, tetGradient } from "@/lib/theme";
import type { OrderDetail, PaymentMethod, PlaceOrderResponse } from "@/lib/types";
import { AppBar, Badge, Banner, BookingStepper, BottomBar, Button, Card, Divider, Line, Loading, Row, Text } from "@/components/ui";
import { OrderProgress } from "@/components/OrderProgress";
import { DatePicker } from "@/components/DatePicker";
import { ETickets } from "@/components/ETicket";
import { ExchangeTickets } from "@/components/ExchangeTickets";
import { ReturnTickets } from "@/components/ReturnTickets";

const POLL_MS = 3000;

const openOrder = (orderNumber: string) => router.push({ pathname: "/checkout/[orderNumber]", params: { orderNumber } });

export default function CheckoutScreen() {
  const { t } = useI18n();
  /** payment: "success" or "failed" when coming back from the VNPAY or MoMo page. */
  const { orderNumber, payment } = useLocalSearchParams<{ orderNumber: string; payment?: string }>();
  const { status } = useAuth();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("VNPAY");
  const [disabledMethods, setDisabledMethods] = useState<string[]>([]);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payInfo, setPayInfo] = useState<string | null>(null);
  /** The other half of a round trip; paying either order pays both. */
  const [other, setOther] = useState<OrderDetail | null>(null);
  const [pickReturn, setPickReturn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const terminalRef = useRef(false);

  useEffect(() => {
    // When this fails every method stays open, and paying explains itself.
    api.get<{ disabled: string[] }>("/payments/methods").then((r) => setDisabledMethods(r.disabled ?? []), () => undefined);
  }, []);

  const load = useCallback(async () => {
    try {
      const o = await api.get<OrderDetail>(`/orders/${encodeURIComponent(orderNumber)}`);
      setOrder(o);
      setOther(o.pairedOrder ? await api.get<OrderDetail>(`/orders/${encodeURIComponent(o.pairedOrder)}`).catch(() => null) : null);
      setLoadError(null);
      terminalRef.current = isTerminal(o.status);
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, [orderNumber]);

  // Poll while this screen is focused and the saga hasn't finished.
  useFocusEffect(
    useCallback(() => {
      if (status !== "authenticated") return;
      void load();
      const id = setInterval(() => {
        if (!terminalRef.current) void load();
      }, POLL_MS);
      return () => clearInterval(id);
    }, [load, status]),
  );

  const awaiting = isAwaitingPayment(order?.status);
  useEffect(() => {
    if (!awaiting) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [awaiting]);

  if (status === "loading") return <Loading />;
  if (status === "guest") return <Redirect href={{ pathname: "/login", params: { returnTo: `/checkout/${orderNumber}` } }} />;

  if (!order)
    return (
      <View style={{ flex: 1 }}>
        <AppBar title={t("pay.order")} subtitle={orderNumber} />
        {loadError ? (
          <View style={{ padding: 16, gap: 12 }}>
            <Banner message={loadError} />
            <Button kind="secondary" title={t("common.retry")} icon="refresh" onPress={load} />
          </View>
        ) : (
          <Loading label={t("common.loadingOrders")} />
        )}
      </View>
    );

  const deadline = awaiting ? (holdDeadlineMs(order, now) ?? 0) : 0;
  const remaining = deadline ? deadline - now : 0;
  const holdExpired = awaiting && !!deadline && remaining <= 0;
  const completed = isCompleted(order.status);
  const failed = isFailed(order.status);
  /** Given back by the customer, who paid a fee for it; an order the system cancelled is refunded in full. */
  const returned = failed && returnedByCustomer(order);
  const newOrder = replacedBy(order);
  const payTogether = awaiting && !!other && isAwaitingPayment(other.status);
  const toPay = Number(order.totalAmount) + (payTogether ? Number(other.totalAmount) : 0);
  const first = order.passengers?.[0];
  const badge = statusBadge(order);

  const pay = async () => {
    setPayError(null);
    setPayInfo(null);
    setPaying(true);
    try {
      const res = await api.post<PlaceOrderResponse>(`/orders/${encodeURIComponent(orderNumber)}/pay`, {
        paymentMethod: method,
        returnUrl: checkoutUrl(orderNumber),
      });
      if (res.accepted && res.paymentUrl) {
        await openPaymentPage(res.paymentUrl);
        return;
      }
      if (!res.accepted) setPayError(res.message || res.failureCode || t("pay.notAccepted"));
      else setPayInfo(res.message || t("pay.sent"));
      terminalRef.current = false;
      await load();
    } catch (e) {
      setPayError(errorMessage(e));
    } finally {
      setPaying(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const summary = (
    <Card>
      <Row gap={10}>
        <View style={{ backgroundColor: colors.navyLight, padding: 8, borderRadius: 10 }}>
          <Ionicons name="train-outline" size={20} color={colors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <Text v="bodyStrong">
            {first?.departureStation || "—"} → {first?.arrivalStation || "—"}
          </Text>
          <Text v="caption" color={colors.text2}>
            {formatDateTime(first?.departureTime)} · {seatClassName(first?.seatClass || "-")}
          </Text>
        </View>
        <Badge label={badge.label} bg={badge.bg} fg={badge.fg} />
      </Row>
      <Divider />
      <Line k={t("pay.orderNo")} v={order.orderNumber} />
      <Line k={t("pay.ticketCount")} v={t("common.tickets", { n: order.quantity })} />
      {order.passengers.map((p, i) => (
        <Line key={i} k={t("pay.passengerLine", { n: i + 1, name: p.passengerName })} v={`${ticketState(p) === "valid" ? "" : `${t(`ticket.${ticketState(p) as "used" | "exchanging" | "exchanged" | "returned"}`)} · `}${p.seatNumber ? t("common.seat", { seats: p.seatNumber }) : t("common.autoSeat")} · ${formatVnd(p.ticketPrice)}`} />
      ))}
      {!awaiting ? <Line k={t("pay.method")} v={paymentLabel(order.paymentMethod)} /> : null}
      {order.trackingCode ? <Line k={t("pay.tracking")} v={order.trackingCode} /> : null}
      <Divider />
      <Line k={t("common.total")} v={formatVnd(order.totalAmount)} color={colors.vermilion} strong />
      {order.exchangeOf ? <Line k={t("exchange.replaces")} v={order.exchangeOf} /> : null}
      {other ? (
        <>
          <Divider />
          <Row>
            <View style={{ flex: 1 }}>
              <Text v="smallStrong">{t("pair.other")}</Text>
              <Text v="caption" color={colors.text2}>
                {other.passengers[0]?.departureStation} → {other.passengers[0]?.arrivalStation} · {formatDateTime(other.passengers[0]?.departureTime)}
              </Text>
            </View>
            <Button small kind="secondary" title={formatVnd(other.totalAmount)} onPress={() => openOrder(other.orderNumber)} />
          </Row>
          {payTogether ? <Line k={t("pair.total")} v={formatVnd(toPay)} color={colors.vermilion} strong /> : null}
        </>
      ) : null}
    </Card>
  );

  // ---------- Completed: celebratory header + e-tickets ----------
  if (completed)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <SuccessHeader orderNumber={order.orderNumber} />
        <ScrollView style={{ marginTop: -44 }} contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 14 }}>
          <ETickets order={order} />
          <OrderProgress order={order} />
          {summary}
          <Row gap={10}>
            <Button
              kind="secondary"
              icon="share-outline"
              title={t("pay.share")}
              style={{ flex: 1 }}
              onPress={() =>
                Share.share({
                  message: t("pay.shareText", {
                    order: order.orderNumber,
                    from: first?.departureStation ?? "",
                    to: first?.arrivalStation ?? "",
                    time: formatDateTime(first?.departureTime),
                    passengers: order.passengers.map((p) => t("pay.sharePassenger", { name: p.passengerName, seat: p.seatNumber || "?" })).join("; "),
                  }),
                })
              }
            />
            <Button kind="navy" icon="ticket-outline" title={t("common.myTickets")} style={{ flex: 1 }} onPress={() => router.replace("/orders")} />
          </Row>
          {order.exchangeOf ? null : (
            <>
              <ExchangeTickets order={order} />
              <ReturnTickets order={order} onReturned={load} />
            </>
          )}
        </ScrollView>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar title={awaiting ? t("step.payment") : t("pay.status")} subtitle={t("pay.orderNoValue", { order: order.orderNumber })} onBack={() => (router.canGoBack() ? router.back() : router.replace("/orders"))} />
      {awaiting ? <BookingStepper active={3} /> : null}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.navy} />}>
        {awaiting && !holdExpired ? (
          <Row gap={12} style={{ padding: 16, borderRadius: radius.lg, backgroundColor: colors.vermilionLight, borderWidth: 1, borderColor: colors.vermilion }}>
            <View style={{ backgroundColor: colors.vermilion, padding: 10, borderRadius: 22 }}>
              <Ionicons name="time-outline" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text v="bodyStrong">{t("pay.holding")}</Text>
              <Text v="caption" color={colors.text2}>
                {t("pay.payBefore", { time: deadline ? formatDateTime(new Date(deadline).toISOString()) : t("pay.deadline") })}
              </Text>
            </View>
            {deadline ? (
              <View style={{ backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}>
                <Text v="title" color={colors.vermilion} accessibilityLabel={t("pay.remaining", { time: formatCountdown(remaining) })}>
                  {formatCountdown(remaining)}
                </Text>
              </View>
            ) : null}
          </Row>
        ) : null}
        {holdExpired ? <Banner message={t("pay.expired")} /> : null}
        {failed ? <Banner message={newOrder ? t("exchange.replacedBy", { order: newOrder }) : returned ? t("return.done") : t("pay.failed", { status: badge.label })} /> : null}
        {failed && newOrder ? <Button kind="secondary" title={t("exchange.open")} onPress={() => openOrder(newOrder)} /> : null}
        {failed && Number(order.refundAmount) ? (
          <Banner kind="info" message={t(order.paymentMethod === "CASH" ? "return.refundedCash" : "return.refunded", { amount: formatVnd(order.refundAmount) })} />
        ) : null}
        {!awaiting && !failed ? (
          <Banner kind="info" icon="sync-outline" message={t("pay.processing")} />
        ) : null}
        {payInfo ? <Banner kind="success" message={payInfo} /> : null}
        {payError ? <Banner message={payError} /> : null}
        {awaiting && !holdExpired && payment === "failed" && !payError && !paying ? <Banner kind="warning" message={t("pay.notCompleted")} /> : null}
        {failed && payment === "success" ? <Banner kind="info" message={t("pay.refunded")} /> : null}
        {loadError ? <Banner kind="warning" message={t("pay.refreshFailed", { error: loadError })} /> : null}

        {summary}

        {awaiting && !holdExpired ? (
          <Card>
            <Text v="bodyStrong">{t("pay.methods")}</Text>
            {PAYMENT_METHODS.map((m) => {
              const on = m.value === method;
              const disabled = disabledMethods.includes(m.value);
              return (
                <Pressable
                  key={m.value}
                  onPress={() => setMethod(m.value)}
                  disabled={disabled}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled }}
                  style={{
                    opacity: disabled ? 0.55 : 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: 12,
                    borderRadius: radius.md,
                    borderWidth: on ? 1.5 : 1,
                    borderColor: on ? colors.navy : colors.border,
                    backgroundColor: on ? colors.navyLight : colors.surface,
                  }}
                >
                  <View style={{ padding: 8, borderRadius: 10, backgroundColor: on ? colors.surface : colors.bg }}>
                    <Ionicons name={m.icon as never} size={20} color={colors.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text v="smallStrong">{t(`pay.${m.value}`)}</Text>
                    <Text v="caption" color={colors.text3}>
                      {disabled ? t("pay.unavailable") : t(`pay.${m.value}.hint`)}
                    </Text>
                  </View>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.navy : colors.disabled }} />
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        {awaiting && !holdExpired && !order.pairedOrder && !order.exchangeOf && first?.arrivalStation ? (
          <Card>
            <Text v="bodyStrong">{t("pair.title")}</Text>
            <Text v="small" color={colors.text2}>
              {t("pair.hint")}
            </Text>
            <Button small kind="secondary" icon="repeat-outline" title={t("pair.add")} onPress={() => setPickReturn(true)} />
          </Card>
        ) : null}

        <OrderProgress order={order} polling={!isTerminal(order.status)} />
      </ScrollView>

      {awaiting && !holdExpired ? (
        <BottomBar>
          <Row gap={6} justify="center">
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.success} />
            <Text v="caption" color={colors.text2}>
              {t("pay.safe")}
            </Text>
          </Row>
          <Button title={t("pay.payAmount", { amount: formatVnd(toPay) })} onPress={pay} loading={paying} />
        </BottomBar>
      ) : failed || holdExpired ? (
        <BottomBar>
          <Button title={t("pay.bookAgain")} icon="search" onPress={() => router.replace("/")} />
        </BottomBar>
      ) : null}
      {pickReturn ? (
        <DatePicker
          value={addDays((first?.departureTime ?? todayIso()).slice(0, 10), 3)}
          origin={first?.arrivalStation}
          destination={first?.departureStation}
          onSelect={(date) =>
            router.push({
              pathname: "/trips",
              params: { origin: first?.arrivalStation, destination: first?.departureStation, date, passengers: String(order.quantity), pair: order.orderNumber },
            })
          }
          onClose={() => setPickReturn(false)}
        />
      ) : null}
    </View>
  );
}

function SuccessHeader({ orderNumber }: { orderNumber: string }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={tetGradient} style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 64, alignItems: "center", gap: 8 }}>
      <StatusBar style="light" />
      <Pressable style={{ alignSelf: "flex-end" }} hitSlop={12} onPress={() => router.replace("/orders")} accessibilityLabel={t("common.close")}>
        <Ionicons name="close" size={26} color="#fff" />
      </Pressable>
      <View style={{ backgroundColor: colors.gold, padding: 12, borderRadius: 40 }}>
        <Ionicons name="checkmark" size={32} color="#7a1010" />
      </View>
      <Text v="title" color="#fff">
        {t("pay.success")}
      </Text>
      <Text v="small" color={colors.goldLight} style={{ textAlign: "center" }}>
        {t("pay.successHint", { order: orderNumber })}
      </Text>
    </LinearGradient>
  );
}
