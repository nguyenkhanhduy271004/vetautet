import { useState } from "react";
import { FlatList, useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { ticketState } from "@/lib/fares";
import { formatDayMonth, formatTime, seatClassName } from "@/lib/format";
import { colors, radius, shadow } from "@/lib/theme";
import type { OrderDetail, PassengerDetail } from "@/lib/types";
import { Badge, Row, Text } from "./ui";

/** Swipeable boarding passes, one per passenger, each with the QR code that is also in the ticket email. */
export function ETickets({ order }: { order: OrderDetail }) {
  const { width } = useWindowDimensions();
  const cardW = width - 32;
  const [index, setIndex] = useState(0);
  const list = order.passengers?.length ? order.passengers : [];
  if (!list.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <FlatList
        data={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / cardW))}
        renderItem={({ item, index: i }) => <Ticket order={order} p={item} no={i + 1} width={cardW} />}
      />
      {list.length > 1 ? (
        <Row gap={6} justify="center">
          {list.map((_, i) => (
            <View key={i} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.navy : colors.disabled }} />
          ))}
        </Row>
      ) : null}
    </View>
  );
}

function Ticket({ order, p, no, width }: { order: OrderDetail; p: PassengerDetail; no: number; width: number }) {
  const { t } = useI18n();
  const issued = order.status?.toUpperCase() === "COMPLETED";
  const state = ticketState(p);
  const gone = state === "returned" || state === "exchanged";
  // Without a code (a server that signs none) it is only the booking reference: no ID number in a QR anyone can read.
  const qrValue = p.ticketCode ?? order.orderNumber;
  return (
    <View style={{ width, backgroundColor: colors.surface, borderRadius: radius.xl, ...shadow.card }}>
      <View style={{ padding: 16, gap: 12 }}>
        <Row>
          <Row gap={6} style={{ backgroundColor: colors.navyLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm }}>
            <Ionicons name="train-outline" size={15} color={colors.navy} />
            <Text v="smallStrong" color={colors.navy}>
              {t("ticket.no", { n: no, total: order.passengers.length })}
            </Text>
          </Row>
          <View style={{ flex: 1 }} />
          <Badge
            label={t(!issued ? "ticket.notIssued" : state === "valid" ? "ticket.issued" : `ticket.${state}`)}
            bg={gone ? colors.border : issued ? colors.successLight : colors.goldLight}
            fg={gone ? colors.text2 : issued ? colors.success : colors.warning}
          />
        </Row>
        <Row>
          <View style={{ flex: 1 }}>
            <Text v="display" color={colors.navy} numberOfLines={1}>
              {p.departureStation || "—"}
            </Text>
            <Text v="caption" color={colors.text2}>
              {formatTime(p.departureTime)} · {formatDayMonth(p.departureTime)}
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color={colors.text3} />
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text v="display" color={colors.navy} numberOfLines={1}>
              {p.arrivalStation || "—"}
            </Text>
          </View>
        </Row>
      </View>
      <Row gap={4}>
        <View style={{ width: 10, height: 20, borderTopRightRadius: 10, borderBottomRightRadius: 10, backgroundColor: colors.bg }} />
        <View style={{ flex: 1, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: colors.border }} />
        <View style={{ width: 10, height: 20, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, backgroundColor: colors.bg }} />
      </Row>
      <Row gap={14} align="center" style={{ padding: 16 }}>
        {gone ? null : (
          <View style={{ padding: 6, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, opacity: issued && state !== "used" ? 1 : 0.25 }}>
            <QRCode value={qrValue} size={104} color={colors.text} backgroundColor="#fff" />
          </View>
        )}
        <View style={{ flex: 1, gap: 8 }}>
          <KV k={t("ticket.passenger")} v={p.passengerType && p.passengerType !== "ADULT" ? `${p.passengerName} · ${t(`type.${p.passengerType}`)}` : p.passengerName} />
          <KV k={t("ticket.classSeat")} v={`${seatClassName(p.seatClass || "-")} · ${p.seatNumber ? t("common.seat", { seats: p.seatNumber }) : t("ticket.assigning")}`} />
          <KV k={t("ticket.reference")} v={order.orderNumber} color={colors.vermilion} />
        </View>
      </Row>
    </View>
  );
}

function KV({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <View>
      <Text v="caption" color={colors.text3}>
        {k}
      </Text>
      <Text v="smallStrong" color={color ?? colors.text}>
        {v}
      </Text>
    </View>
  );
}
