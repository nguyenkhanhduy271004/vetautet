import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { api, errorMessage } from "@/lib/api";
import { formatCountdown, formatDateTime, formatVnd } from "@/lib/format";
import { holdDeadlineMs, isAwaitingPayment, isCompleted, isFailed, isTerminal, PAYMENT_METHODS, paymentLabel, statusBadge } from "@/lib/orders";
import { colors, radius, tetGradient } from "@/lib/theme";
import type { OrderDetail, PaymentMethod, PlaceOrderResponse } from "@/lib/types";
import { AppBar, Badge, Banner, BookingStepper, BottomBar, Button, Card, Divider, Line, Loading, Row, Text } from "@/components/ui";
import { OrderProgress } from "@/components/OrderProgress";
import { ETickets } from "@/components/ETicket";

const POLL_MS = 3000;

export default function CheckoutScreen() {
  const { orderNumber } = useLocalSearchParams<{ orderNumber: string }>();
  const { status } = useAuth();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("VNPAY");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payInfo, setPayInfo] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const terminalRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const o = await api.get<OrderDetail>(`/orders/${encodeURIComponent(orderNumber)}`);
      setOrder(o);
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
        <AppBar title="Đơn hàng" subtitle={orderNumber} />
        {loadError ? (
          <View style={{ padding: 16, gap: 12 }}>
            <Banner message={loadError} />
            <Button kind="secondary" title="Thử lại" icon="refresh" onPress={load} />
          </View>
        ) : (
          <Loading label="Đang tải đơn hàng…" />
        )}
      </View>
    );

  const deadline = awaiting ? (holdDeadlineMs(order, now) ?? 0) : 0;
  const remaining = deadline ? deadline - now : 0;
  const holdExpired = awaiting && !!deadline && remaining <= 0;
  const completed = isCompleted(order.status);
  const failed = isFailed(order.status);
  const first = order.passengers?.[0];
  const badge = statusBadge(order);

  const pay = async () => {
    setPayError(null);
    setPayInfo(null);
    setPaying(true);
    try {
      const res = await api.post<PlaceOrderResponse>(`/orders/${encodeURIComponent(orderNumber)}/pay`, { paymentMethod: method });
      if (!res.accepted) setPayError(res.message || res.failureCode || "Thanh toán chưa được chấp nhận");
      else setPayInfo(res.message || "Đã gửi yêu cầu thanh toán. Hệ thống đang giữ chỗ và phát hành vé…");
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
            {formatDateTime(first?.departureTime)} · {first?.seatClass || "-"}
          </Text>
        </View>
        <Badge label={badge.label} bg={badge.bg} fg={badge.fg} />
      </Row>
      <Divider />
      <Line k="Mã đơn" v={order.orderNumber} />
      <Line k="Số vé" v={`${order.quantity} vé`} />
      {order.passengers.map((p, i) => (
        <Line key={i} k={`HK${i + 1}: ${p.passengerName}`} v={`${p.seatNumber ? `Ghế ${p.seatNumber}` : "Tự xếp chỗ"} · ${formatVnd(p.ticketPrice)}`} />
      ))}
      {!awaiting ? <Line k="Phương thức" v={paymentLabel(order.paymentMethod)} /> : null}
      {order.trackingCode ? <Line k="Mã vận đơn" v={order.trackingCode} /> : null}
      <Divider />
      <Line k="Tổng thanh toán" v={formatVnd(order.totalAmount)} color={colors.vermilion} strong />
    </Card>
  );

  // ---------- Completed: celebratory header + e-tickets ----------
  if (completed)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <SuccessHeader orderNumber={order.orderNumber} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 14, marginTop: -44 }}>
          <ETickets order={order} />
          <OrderProgress order={order} />
          {summary}
          <Row gap={10}>
            <Button
              kind="secondary"
              icon="share-outline"
              title="Chia sẻ"
              style={{ flex: 1 }}
              onPress={() =>
                Share.share({
                  message: `Vé tàu Tết ${order.orderNumber}: ${first?.departureStation} → ${first?.arrivalStation}, ${formatDateTime(first?.departureTime)}. ${order.passengers
                    .map((p) => `${p.passengerName} - ghế ${p.seatNumber || "?"}`)
                    .join("; ")}`,
                })
              }
            />
            <Button kind="navy" icon="ticket-outline" title="Vé của tôi" style={{ flex: 1 }} onPress={() => router.replace("/orders")} />
          </Row>
        </ScrollView>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar title={awaiting ? "Thanh toán" : "Trạng thái đơn"} subtitle={`Mã đơn ${order.orderNumber}`} onBack={() => (router.canGoBack() ? router.back() : router.replace("/orders"))} />
      {awaiting ? <BookingStepper active={3} /> : null}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.navy} />}>
        {awaiting && !holdExpired ? (
          <Row gap={12} style={{ padding: 16, borderRadius: radius.lg, backgroundColor: colors.vermilionLight, borderWidth: 1, borderColor: colors.vermilion }}>
            <View style={{ backgroundColor: colors.vermilion, padding: 10, borderRadius: 22 }}>
              <Ionicons name="time-outline" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text v="bodyStrong">Đang giữ chỗ cho bạn</Text>
              <Text v="caption" color={colors.text2}>
                Hoàn tất thanh toán trước {deadline ? formatDateTime(new Date(deadline).toISOString()) : "hạn giữ chỗ"} để không mất chỗ
              </Text>
            </View>
            {deadline ? (
              <View style={{ backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}>
                <Text v="title" color={colors.vermilion} accessibilityLabel={`Còn ${formatCountdown(remaining)}`}>
                  {formatCountdown(remaining)}
                </Text>
              </View>
            ) : null}
          </Row>
        ) : null}
        {holdExpired ? <Banner message="Đã hết thời gian giữ chỗ. Đơn sẽ bị hủy tự động, vui lòng đặt chuyến mới." /> : null}
        {failed ? <Banner message={`Đơn hàng không thành công (${badge.label}). Vui lòng đặt chuyến mới.`} /> : null}
        {!awaiting && !failed ? (
          <Banner kind="info" icon="sync-outline" message="Hệ thống đang xác nhận thanh toán, giữ chỗ và phát hành vé. Màn hình sẽ tự cập nhật." />
        ) : null}
        {payInfo ? <Banner kind="success" message={payInfo} /> : null}
        {payError ? <Banner message={payError} /> : null}
        {loadError ? <Banner kind="warning" message={`Không cập nhật được trạng thái: ${loadError}`} /> : null}

        {summary}

        {awaiting && !holdExpired ? (
          <Card>
            <Text v="bodyStrong">Phương thức thanh toán</Text>
            {PAYMENT_METHODS.map((m) => {
              const on = m.value === method;
              return (
                <Pressable
                  key={m.value}
                  onPress={() => setMethod(m.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={{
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
                    <Text v="smallStrong">{m.label}</Text>
                    <Text v="caption" color={colors.text3}>
                      {m.hint}
                    </Text>
                  </View>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.navy : colors.disabled }} />
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        <OrderProgress order={order} polling={!isTerminal(order.status)} />
      </ScrollView>

      {awaiting && !holdExpired ? (
        <BottomBar>
          <Row gap={6} justify="center">
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.success} />
            <Text v="caption" color={colors.text2}>
              Thanh toán an toàn · không trừ tiền 2 lần
            </Text>
          </Row>
          <Button title={`Thanh toán ${formatVnd(order.totalAmount)}`} onPress={pay} loading={paying} />
        </BottomBar>
      ) : failed || holdExpired ? (
        <BottomBar>
          <Button title="Đặt chuyến mới" icon="search" onPress={() => router.replace("/")} />
        </BottomBar>
      ) : null}
    </View>
  );
}

function SuccessHeader({ orderNumber }: { orderNumber: string }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={tetGradient} style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 64, alignItems: "center", gap: 8 }}>
      <StatusBar style="light" />
      <Pressable style={{ alignSelf: "flex-end" }} hitSlop={12} onPress={() => router.replace("/orders")} accessibilityLabel="Đóng">
        <Ionicons name="close" size={26} color="#fff" />
      </Pressable>
      <View style={{ backgroundColor: colors.gold, padding: 12, borderRadius: 40 }}>
        <Ionicons name="checkmark" size={32} color="#7a1010" />
      </View>
      <Text v="title" color="#fff">
        Đặt vé thành công!
      </Text>
      <Text v="small" color={colors.goldLight} style={{ textAlign: "center" }}>
        Đơn {orderNumber} đã hoàn tất. Chúc bạn một chuyến về quê an lành, năm mới vạn sự như ý.
      </Text>
    </LinearGradient>
  );
}
