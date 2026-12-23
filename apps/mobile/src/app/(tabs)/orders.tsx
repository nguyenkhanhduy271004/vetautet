import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { api, ApiError, errorMessage, qs } from "@/lib/api";
import { formatDateTime, formatVnd, seatClassName } from "@/lib/format";
import { isAwaitingPayment, isCompleted, isFailed, isTerminal, ORDER_STEPS, statusBadge, stepIndex } from "@/lib/orders";
import { colors } from "@/lib/theme";
import type { OrderDetail, OrdersResponse } from "@/lib/types";
import { Badge, Banner, Button, Card, Divider, EmptyState, Loading, Row, Segmented, Text } from "@/components/ui";

type Tab = "upcoming" | "past" | "cancelled";

function departure(o: OrderDetail): number {
  const t = o.passengers?.[0]?.departureTime;
  return t ? new Date(t).getTime() : 0;
}

function classify(o: OrderDetail, now: number): Tab {
  if (isFailed(o.status)) return "cancelled";
  const dep = departure(o);
  return dep && dep < now ? "past" : "upcoming";
}

export default function OrdersScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const [orders, setOrders] = useState<OrderDetail[] | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>("upcoming");
  // The list endpoint returns orders without passengers (route, time, seats); details are fetched
  // per order and kept until that order's status changes.
  const details = useRef(new Map<string, OrderDetail>());

  const withDetails = useCallback(async (list: OrderDetail[]): Promise<OrderDetail[]> => {
    const stale = list.filter((o) => !o.passengers?.length && details.current.get(o.orderNumber)?.status !== o.status);
    await Promise.all(
      stale.map((o) =>
        api
          .get<OrderDetail>(`/orders/${encodeURIComponent(o.orderNumber)}`)
          .then((d) => void details.current.set(o.orderNumber, d))
          .catch(() => undefined),
      ),
    );
    return list.map((o) => {
      const d = details.current.get(o.orderNumber);
      return o.passengers?.length || !d ? o : { ...o, ...d, status: o.status };
    });
  }, []);

  const load = useCallback(async () => {
    try {
      // The server reads one order table per month and fails if a month's table is missing,
      // so fall back to the web app's 3-month window when the longer one errors.
      const res = await api
        .get<OrdersResponse>(`/users/me/orders${qs({ months: 6, limit: 100 })}`)
        .catch((e) => {
          if (e instanceof ApiError && e.statusCode >= 500) return api.get<OrdersResponse>(`/users/me/orders${qs({ months: 3, limit: 100 })}`);
          throw e;
        });
      setOrders(await withDetails(res.orders ?? []));
      setLoadedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [withDetails]);

  useFocusEffect(
    useCallback(() => {
      if (status !== "authenticated") return;
      void load();
      // Keep in-flight orders fresh while the list is open.
      const id = setInterval(() => void load(), 5000);
      return () => clearInterval(id);
    }, [status, load]),
  );

  const groups = useMemo(() => {
    const g: Record<Tab, OrderDetail[]> = { upcoming: [], past: [], cancelled: [] };
    for (const o of orders ?? []) g[classify(o, loadedAt)].push(o);
    g.upcoming.sort((a, b) => departure(a) - departure(b));
    g.past.sort((a, b) => departure(b) - departure(a));
    g.cancelled.sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime());
    return g;
  }, [orders, loadedAt]);

  const header = (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: colors.surface, gap: 12 }}>
      <StatusBar style="dark" />
      <Text v="display">{t("common.myTickets")}</Text>
      {status === "authenticated" ? (
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "upcoming", label: `${t("orders.upcoming")}${groups.upcoming.length ? ` (${groups.upcoming.length})` : ""}` },
            { value: "past", label: t("orders.past") },
            { value: "cancelled", label: t("status.CANCELLED") },
          ]}
        />
      ) : null}
    </View>
  );

  if (status === "loading") return <Loading />;
  if (status === "guest")
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {header}
        <EmptyState
          icon="ticket-outline"
          title={t("orders.loginTitle")}
          description={t("orders.loginHint")}
          action={<Button small title={t("common.login")} onPress={() => router.push({ pathname: "/login", params: { returnTo: "/orders" } })} />}
        />
      </View>
    );

  const list = groups[tab];
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      {orders === null && !error ? (
        <Loading label={t("common.loadingOrders")} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(o) => o.orderNumber}
          contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.navy}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={error ? <Banner message={error} /> : undefined}
          ListEmptyComponent={
            <EmptyState
              icon="ticket-outline"
              title={tab === "upcoming" ? t("orders.noUpcoming") : tab === "past" ? t("orders.noPast") : t("orders.noCancelled")}
              description={tab === "upcoming" ? t("orders.noUpcomingHint") : undefined}
              action={tab === "upcoming" ? <Button small title={t("home.search")} onPress={() => router.navigate("/")} /> : undefined}
            />
          }
          renderItem={({ item }) => <OrderCard order={item} />}
        />
      )}
    </View>
  );
}

function OrderCard({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const p = order.passengers?.[0];
  const badge = statusBadge(order);
  const processing = !isTerminal(order.status) && !isAwaitingPayment(order.status);
  const failed = isFailed(order.status);
  const step = stepIndex(order);
  const open = () => router.push({ pathname: "/checkout/[orderNumber]", params: { orderNumber: order.orderNumber } });
  return (
    <Card onPress={open}>
      <Row>
        <Text v="caption" color={colors.text3} style={{ flex: 1 }}>
          {order.orderNumber}
        </Text>
        <Badge label={badge.label} bg={badge.bg} fg={badge.fg} />
      </Row>
      <View style={{ gap: 2 }}>
        <Text v="bodyStrong">
          {p?.departureStation || "—"} → {p?.arrivalStation || "—"}
        </Text>
        <Text v="small" color={colors.text2}>
          {formatDateTime(p?.departureTime)}
        </Text>
        <Text v="caption" color={colors.text3}>
          {t("common.tickets", { n: order.quantity })} · {seatClassName(p?.seatClass || "-")}
          {order.passengers?.some((x) => x.seatNumber) ? ` · ${t("common.seat", { seats: order.passengers.map((x) => x.seatNumber).filter(Boolean).join(", ") })}` : ""}
        </Text>
      </View>
      {processing ? (
        <View style={{ gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" }}>
            <View style={{ width: `${((step + 1) / ORDER_STEPS.length) * 100}%`, height: 6, backgroundColor: colors.warning }} />
          </View>
          <Text v="caption" color={colors.warning}>
            {t("orders.step", { n: step + 1, total: ORDER_STEPS.length, step: t(ORDER_STEPS[step]) })}
          </Text>
        </View>
      ) : null}
      <Divider />
      <Row>
        <Text v="bodyStrong" color={failed ? colors.text3 : colors.vermilion} style={{ flex: 1 }}>
          {formatVnd(order.totalAmount)}
        </Text>
        {failed ? (
          <Button small kind="primary" title={t("orders.rebook")} onPress={() => router.navigate("/")} />
        ) : (
          <Button
            small
            kind={isAwaitingPayment(order.status) ? "primary" : "secondary"}
            title={isAwaitingPayment(order.status) ? t("orders.pay") : isCompleted(order.status) ? t("orders.view") : t("orders.track")}
            onPress={open}
          />
        )}
      </Row>
    </Card>
  );
}
