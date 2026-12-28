import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { formatDateTime, formatVnd, shortSeatClass } from "@/lib/format";
import { hasStarted, timeLeft, vietnamTime } from "@/lib/promotion";
import { colors, radius } from "@/lib/theme";
import type { Promotion } from "@/lib/types";
import { Divider, Row, Text } from "./ui";

const SHOWN = 3;

/** A promotion with its countdown; every departure listed opens its seats. `onEnd` runs when it is over. */
export function PromotionCard({ promotion, passengers, onEnd }: { promotion: Promotion; passengers: number; onEnd: () => void }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const running = hasStarted(promotion, now);
  const until = vietnamTime(running ? promotion.endsAt : promotion.startsAt);
  const over = now >= until;

  useEffect(() => {
    if (over) {
      onEnd();
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [over, onEnd]);

  const left = timeLeft(until, now);
  const more = promotion.itemCount - SHOWN;

  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" }}>
      <View style={{ backgroundColor: colors.vermilion, padding: 16, gap: 4 }}>
        <Text v="heading" color="#fff">
          {promotion.name}
        </Text>
        {promotion.description ? (
          <Text v="small" color="#fff">
            {promotion.description}
          </Text>
        ) : null}
        {promotion.maxTickets > 0 ? (
          <Text v="smallStrong" color="#fff">
            {t("promo.left", { n: Math.max(0, promotion.maxTickets - promotion.ticketsSold) })}
          </Text>
        ) : null}
        <Row style={{ marginTop: 6, justifyContent: "space-between" }}>
          <Text v="small" color="#fff">
            {t(running ? "promo.endsIn" : "promo.startsIn")}
          </Text>
          <Text v="title" color="#fff" style={{ fontVariant: ["tabular-nums"] }}>
            {left.days > 0 ? `${t("promo.days", { n: left.days })} ` : ""}
            {left.clock}
          </Text>
        </Row>
      </View>
      {promotion.items.slice(0, SHOWN).map((item, i) => (
        <View key={item.ticketItemId}>
          {i > 0 ? <Divider /> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: "/trips/[tripId]",
                params: { tripId: String(item.tripId), passengers: String(passengers), ticketItemId: String(item.ticketItemId) },
              })
            }
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? colors.bg : undefined })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text v="bodyStrong" numberOfLines={1}>
                {item.originName} → {item.destinationName}
              </Text>
              <Text v="caption" color={colors.text2} numberOfLines={1}>
                {item.trainName} · {formatDateTime(item.departureTime)}
              </Text>
              <Text v="caption" color={colors.text2} numberOfLines={1}>
                {shortSeatClass(item.seatClass)}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text v="caption" color={colors.text3} style={{ textDecorationLine: "line-through" }}>
                {formatVnd(item.regularPrice)}
              </Text>
              <Text v="bodyStrong" color={colors.vermilion}>
                {formatVnd(item.salePrice)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.text3} />
          </Pressable>
        </View>
      ))}
      {promotion.items.length && (more > 0 || !running) ? (
        <Text v="caption" color={colors.text2} style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 }}>
          {[!running && t("promo.notYet"), more > 0 && t("promo.more", { n: more })].filter(Boolean).join(" ")}
        </Text>
      ) : null}
    </View>
  );
}
