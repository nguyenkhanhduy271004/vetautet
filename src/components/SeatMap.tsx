import { memo, useMemo } from "react";
import { Pressable, View } from "react-native";
import { colors } from "@/lib/theme";
import type { SeatInfo } from "@/lib/types";
import { Row, Text } from "./ui";

type SeatState = "available" | "selected" | "booked";

const SEAT_STYLE: Record<SeatState, { bg: string; fg: string; border?: string }> = {
  available: { bg: colors.surface, fg: colors.text, border: colors.border },
  selected: { bg: colors.navy, fg: "#fff" },
  booked: { bg: colors.border, fg: colors.text3 },
};

const Seat = memo(function Seat({
  seat,
  state,
  passengerNo,
  onPress,
}: {
  seat: SeatInfo;
  state: SeatState;
  passengerNo?: number;
  onPress: (n: string) => void;
}) {
  const s = SEAT_STYLE[state];
  const stateLabel = state === "booked" ? "Đã đặt" : state === "selected" ? `Đang chọn (Hành khách ${passengerNo})` : "Còn trống";
  return (
    <Pressable
      disabled={state === "booked"}
      onPress={() => onPress(seat.seatNumber)}
      accessibilityRole="button"
      accessibilityLabel={`Ghế ${seat.seatNumber} - ${stateLabel}`}
      accessibilityState={{ selected: state === "selected", disabled: state === "booked" }}
      style={({ pressed }) => ({
        flex: 1,
        aspectRatio: 1,
        maxWidth: 52,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: s.bg,
        borderWidth: s.border ? 1.5 : 0,
        borderColor: s.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text v="smallStrong" color={s.fg}>
        {seat.seatNumber}
      </Text>
      {state === "selected" && passengerNo ? (
        <Text v="caption" color={colors.gold} style={{ fontSize: 9, lineHeight: 10 }}>
          HK{passengerNo}
        </Text>
      ) : null}
    </Pressable>
  );
});

/** Vietnamese-railways style carriage: 2 seats + aisle + 2 seats per row, front of the carriage on top. */
export function SeatMap({
  seats,
  selected,
  onToggle,
}: {
  seats: SeatInfo[];
  selected: string[];
  onToggle: (seatNumber: string) => void;
}) {
  const rows = useMemo(() => {
    const out: SeatInfo[][] = [];
    for (let i = 0; i < seats.length; i += 4) out.push(seats.slice(i, i + 4));
    return out;
  }, [seats]);

  const cell = (seat: SeatInfo | undefined, key: string) => {
    if (!seat) return <View key={key} style={{ flex: 1, maxWidth: 52 }} />;
    const idx = selected.indexOf(seat.seatNumber);
    const state: SeatState = idx >= 0 ? "selected" : seat.available ? "available" : "booked";
    return <Seat key={key} seat={seat} state={state} passengerNo={idx >= 0 ? idx + 1 : undefined} onPress={onToggle} />;
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ backgroundColor: colors.bg, borderRadius: 6, paddingVertical: 4, alignItems: "center" }}>
        <Text v="caption" color={colors.text3}>
          ▲ Đầu toa
        </Text>
      </View>
      <Row gap={6} justify="center">
        <Text v="caption" color={colors.text3} style={{ flex: 2, textAlign: "center", maxWidth: 110 }}>
          Cửa sổ
        </Text>
        <View style={{ width: 28 }} />
        <Text v="caption" color={colors.text3} style={{ flex: 2, textAlign: "center", maxWidth: 110 }}>
          Cửa sổ
        </Text>
      </Row>
      {rows.map((row, r) => (
        <Row key={r} gap={6} justify="center">
          {cell(row[0], "a")}
          {cell(row[1], "b")}
          <View style={{ width: 28, alignItems: "center" }}>
            <Text v="caption" color={colors.text3}>
              {String(r + 1).padStart(2, "0")}
            </Text>
          </View>
          {cell(row[2], "c")}
          {cell(row[3], "d")}
        </Row>
      ))}
    </View>
  );
}

export function SeatLegend() {
  const item = (label: string, bg: string, border?: string) => (
    <Row gap={4} key={label}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: bg, borderWidth: border ? 1 : 0, borderColor: border }} />
      <Text v="caption" color={colors.text2}>
        {label}
      </Text>
    </Row>
  );
  return (
    <Row gap={14} justify="center" style={{ flexWrap: "wrap" }}>
      {item("Ghế trống", colors.surface, colors.border)}
      {item("Đang chọn", colors.navy)}
      {item("Đã đặt", colors.border)}
    </Row>
  );
}

