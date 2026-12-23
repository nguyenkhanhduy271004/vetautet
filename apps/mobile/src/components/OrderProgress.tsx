import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { isCompleted, isFailed, ORDER_STEPS, stepIndex } from "@/lib/orders";
import { colors } from "@/lib/theme";
import type { OrderDetail } from "@/lib/types";
import { Card, Text } from "./ui";

/** The order saga as 5 steps (Tạo đơn → … → Hoàn tất). */
export function OrderProgress({ order, polling }: { order: OrderDetail; polling?: boolean }) {
  const { t } = useI18n();
  const current = stepIndex(order);
  const done = isCompleted(order.status);
  const failed = isFailed(order.status);
  return (
    <Card>
      <Text v="smallStrong">{t("progress.title")}</Text>
      <View style={{ flexDirection: "row" }}>
        {ORDER_STEPS.map((label, i) => {
          const reached = done || i < current;
          const active = !done && i === current;
          const bg = reached ? colors.success : active ? (failed ? colors.danger : colors.navy) : colors.border;
          return (
            <View key={label} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "stretch" }}>
                <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? "transparent" : reached || active ? colors.success : colors.border }} />
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
                  {reached ? (
                    <Ionicons name="checkmark" size={14} color="#fff" />
                  ) : active && failed ? (
                    <Ionicons name="close" size={14} color="#fff" />
                  ) : (
                    <Text v="captionStrong" color={active ? "#fff" : colors.text3}>
                      {i + 1}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1, height: 2, backgroundColor: i === ORDER_STEPS.length - 1 ? "transparent" : reached ? colors.success : colors.border }} />
              </View>
              <Text v="caption" color={active ? colors.text : colors.text2} style={{ textAlign: "center" }}>
                {t(label)}
              </Text>
            </View>
          );
        })}
      </View>
      {polling ? (
        <Text v="caption" color={colors.text3}>
          {t("progress.polling", { step: order.sagaStep || "-", status: order.sagaStatus || "-" })}
        </Text>
      ) : null}
    </Card>
  );
}
