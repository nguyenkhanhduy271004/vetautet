import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { comparePrice, dayOffset, effectivePrice, formatDuration, formatTime, formatVnd, shortSeatClass } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { TripSearchResult } from "@/lib/types";
import { Badge, Card, Divider, Row, Text, TrainBadge } from "./ui";

export function TripCard({ trip, onPress }: { trip: TripSearchResult; onPress?: () => void }) {
  const { t } = useI18n();
  const totalLeft = trip.seatClasses.reduce((n, s) => n + Math.max(0, s.stockAvailable), 0);
  const soldOut = totalLeft === 0;
  const promotionName = trip.seatClasses.find((s) => s.stockAvailable > 0 && s.promotionName)?.promotionName;
  const cheapest = trip.seatClasses
    .filter((s) => s.stockAvailable > 0)
    .sort((a, b) => effectivePrice(a) - effectivePrice(b))[0];
  const compare = cheapest ? comparePrice(cheapest) : null;
  const plus = dayOffset(trip.departureTime, trip.arrivalTime);
  const leftColor = soldOut ? colors.text3 : totalLeft <= 10 ? colors.danger : colors.success;

  return (
    <Card onPress={onPress} highlight={promotionName ? colors.vermilion : undefined} style={soldOut ? { opacity: 0.6 } : null}>
      <Row>
        <TrainBadge name={trip.trainName} />
        <Text v="caption" color={colors.text3} style={{ flex: 1 }}>
          {t("trip.classes", { n: trip.seatClasses.length })}
        </Text>
        {promotionName ? <Badge label={promotionName} bg={colors.vermilion} fg="#fff" /> : null}
      </Row>
      <Row gap={10}>
        <View>
          <Text v="title">{formatTime(trip.departureTime)}</Text>
          <Text v="caption" color={colors.text3}>
            {t("trip.station", { code: trip.originCode })}
          </Text>
        </View>
        <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
          <Text v="caption" color={colors.text2}>
            {formatDuration(trip.departureTime, trip.arrivalTime)}
          </Text>
          <Row gap={0} style={{ alignSelf: "stretch" }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.navy }} />
            <View style={{ flex: 1, height: 1.5, backgroundColor: colors.disabled }} />
            <Ionicons name="train" size={12} color={colors.navy} />
            <View style={{ flex: 1, height: 1.5, backgroundColor: colors.disabled }} />
            <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: colors.navy }} />
          </Row>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Row gap={2} align="flex-start">
            <Text v="title">{formatTime(trip.arrivalTime)}</Text>
            {plus > 0 ? (
              <Text v="captionStrong" color={colors.vermilion}>
                +{plus}
              </Text>
            ) : null}
          </Row>
          <Text v="caption" color={colors.text3}>
            {t("trip.station", { code: trip.destinationCode })}
          </Text>
        </View>
      </Row>
      <Divider />
      <Row align="flex-end">
        <View style={{ flex: 1, gap: 4 }}>
          <Text v="caption" color={colors.text2} numberOfLines={1}>
            {trip.seatClasses.map((s) => shortSeatClass(s.seatClass)).join(" · ")}
          </Text>
          <Text v="captionStrong" color={leftColor}>
            {soldOut ? t("common.soldOut") : totalLeft <= 10 ? t("trip.onlyLeft", { n: totalLeft }) : t("common.seatsLeft", { n: totalLeft })}
          </Text>
        </View>
        {soldOut || !cheapest ? (
          <Badge icon="notifications-outline" label={t("watch.start")} bg={colors.border} fg={colors.text2} />
        ) : (
          <View style={{ alignItems: "flex-end" }}>
            {compare ? (
              <Text v="caption" color={colors.text3} style={{ textDecorationLine: "line-through" }}>
                {formatVnd(compare)}
              </Text>
            ) : null}
            <Text v="bodyStrong" color={compare ? colors.vermilion : colors.navy}>
              {t("trip.from", { price: formatVnd(effectivePrice(cheapest)) })}
            </Text>
            <Text v="caption" color={colors.text3}>
              {t("trip.perPassenger")}
            </Text>
          </View>
        )}
      </Row>
    </Card>
  );
}
