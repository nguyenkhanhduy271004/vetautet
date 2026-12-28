import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import type { openTickets } from "@/lib/fares";
import { colors } from "@/lib/theme";
import { Text } from "./ui";

/** Which tickets of an order to return or exchange. Nothing to choose with a single one. */
export function TicketPicker({
  tickets,
  selected,
  onChange,
  disabled,
}: {
  tickets: ReturnType<typeof openTickets>;
  /** Positions within the order. */
  selected: number[];
  onChange: (positions: number[]) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  if (tickets.length < 2) return null;
  return (
    <View>
      <Text v="captionStrong" color={colors.text2}>
        {t("choose.tickets")}
      </Text>
      {tickets.map(({ position, ticket }) => {
        const on = selected.includes(position);
        return (
          <Pressable
            key={position}
            disabled={disabled}
            onPress={() => onChange(on ? selected.filter((p) => p !== position) : [...selected, position].sort((a, b) => a - b))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
          >
            <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={colors.navy} />
            <Text v="small" style={{ flex: 1 }} numberOfLines={1}>
              {ticket.passengerName}
            </Text>
            <Text v="small" color={colors.text2}>
              {ticket.seatNumber}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
