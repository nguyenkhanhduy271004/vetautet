import { memo, useMemo } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useI18n } from "@/context/i18n";
import { comparePrice, effectivePrice, formatVndShort, seatClassName } from "@/lib/format";
import { coachLayout, splitSeat } from "@/lib/seat-layout";
import { colors } from "@/lib/theme";
import type { SeatClassOption, SeatInfo } from "@/lib/types";
import { Row, Text } from "./ui";

type SeatState = "available" | "selected" | "booked";

const SEAT_STYLE: Record<SeatState, { bg: string; fg: string; border: string }> = {
  available: { bg: colors.surface, fg: colors.text, border: colors.text3 },
  selected: { bg: colors.navy, fg: "#fff", border: colors.navy },
  booked: { bg: colors.seatBooked, fg: "#fff", border: colors.seatBooked },
};

const SEAT_HEIGHT = 44;
const GAP = 5;
const MIN_SEAT = 25;
const MAX_SEAT = 48;
/** Screen padding + card padding on both sides. */
const CHROME = 64;

const Seat = memo(function Seat({
  seat,
  state,
  passengerNo,
  width,
  back,
  onPress,
}: {
  seat: SeatInfo;
  state: SeatState;
  passengerNo?: number;
  width: number;
  /** Side of the backrest; berths have none. */
  back?: "left" | "right";
  onPress: (n: string) => void;
}) {
  const { t } = useI18n();
  const s = SEAT_STYLE[state];
  const stateLabel = state === "booked" ? t("seat.booked") : state === "selected" ? t("seat.selectedBy", { n: passengerNo ?? "" }) : t("seat.available");
  return (
    <Pressable
      disabled={state === "booked"}
      onPress={() => onPress(seat.seatNumber)}
      accessibilityRole="button"
      accessibilityLabel={`${t("common.seat", { seats: seat.seatNumber })} - ${stateLabel}`}
      accessibilityState={{ selected: state === "selected", disabled: state === "booked" }}
      style={({ pressed }) => ({
        width,
        height: SEAT_HEIGHT,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: s.bg,
        borderWidth: 1,
        borderColor: s.border,
        overflow: "hidden",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {back ? <View style={{ position: "absolute", top: 0, bottom: 0, [back]: 0, width: 4, backgroundColor: colors.seatBack }} /> : null}
      <Text v="smallStrong" color={s.fg}>
        {splitSeat(seat.seatNumber).number}
      </Text>
      {state === "selected" && passengerNo ? (
        <Text v="caption" color={colors.gold} style={{ fontSize: 9, lineHeight: 10 }}>
          {t("seat.shortPassenger", { n: passengerNo })}
        </Text>
      ) : null}
    </Pressable>
  );
});

/** The coach lying on its side, drawn like the railway's own chart. See lib/seat-layout for the numbering. */
export function SeatMap({
  seats,
  seatClass,
  selected,
  onToggle,
}: {
  seats: SeatInfo[];
  seatClass: string;
  selected: string[];
  onToggle: (seatNumber: string) => void;
}) {
  const { t } = useI18n();
  const available = useWindowDimensions().width - CHROME;
  const layout = useMemo(() => coachLayout(seats, seatClass), [seats, seatClass]);

  const cell = (seat: SeatInfo | null, key: string, width: number, back?: "left" | "right") => {
    if (!seat) return <View key={key} style={{ width, height: SEAT_HEIGHT }} />;
    const idx = selected.indexOf(seat.seatNumber);
    const state: SeatState = idx >= 0 ? "selected" : seat.available ? "available" : "booked";
    return <Seat key={key} seat={seat} state={state} passengerNo={idx >= 0 ? idx + 1 : undefined} width={width} back={back} onPress={onToggle} />;
  };

  if (layout.kind === "berths") {
    const wall = 4;
    const tierLabel = 24;
    const seatWidth = 40;
    const compartmentWidth = seatWidth * 2 + GAP + 10 + wall;
    const perRow = Math.max(1, Math.floor((available - tierLabel - wall) / compartmentWidth));
    const rows = Array.from({ length: Math.ceil(layout.compartments.length / perRow) }, (_, r) => layout.compartments.slice(r * perRow, (r + 1) * perRow));
    return (
      <View style={{ gap: 16, alignSelf: "center" }}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", alignItems: "flex-end" }}>
            <View style={{ width: tierLabel }}>
              {Array.from({ length: layout.tiers }, (_, i) => (
                <View key={i} style={{ height: SEAT_HEIGHT + 12, justifyContent: "center" }}>
                  <Text v="caption" color={colors.text2}>
                    {t("seat.tier", { n: layout.tiers - i })}
                  </Text>
                </View>
              ))}
            </View>
            {row.map((compartment, c) => (
              <View key={c} style={{ width: compartmentWidth + (c === row.length - 1 ? wall : 0) }}>
                <Text v="caption" color={colors.text2} style={{ textAlign: "center", paddingBottom: 6 }}>
                  {t("seat.compartment", { n: r * perRow + c + 1 })}
                </Text>
                <View style={{ borderColor: colors.navy, borderLeftWidth: wall, borderRightWidth: c === row.length - 1 ? wall : 0 }}>
                  {compartment.map((tier, i) => (
                    <View key={i} style={{ height: SEAT_HEIGHT + 12, justifyContent: "flex-end" }}>
                      <Row gap={GAP} justify="center">
                        {cell(tier[0], "a", seatWidth)}
                        {cell(tier[1], "b", seatWidth)}
                      </Row>
                      <View style={{ height: 3, marginTop: 3, backgroundColor: colors.navy }} />
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  // Seats face the middle of the coach, where the two halves meet.
  const columns = layout.columns;
  const half = Math.ceil(columns.length / 2);
  const middle = 12;
  const fit = Math.floor((available - GAP * (columns.length - 1) - middle) / columns.length);
  const width = Math.min(MAX_SEAT, Math.max(MIN_SEAT, fit));
  const line = (rows: number[]) =>
    rows.map((r) => (
      <Row key={r} gap={GAP}>
        {columns.map((col, c) => (
          <View key={c} style={{ marginLeft: c === half ? middle : 0 }}>
            {cell(col[r], String(c), width, c < half ? "left" : "right")}
          </View>
        ))}
      </Row>
    ));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={fit < MIN_SEAT} contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
      <View style={{ gap: GAP }}>
        {line([0, 1])}
        <View style={{ height: 20, justifyContent: "center", alignItems: "center" }}>
          <Text v="caption" color={colors.text2}>
            {t("seat.aisle")}
          </Text>
        </View>
        {line([2, 3])}
      </View>
    </ScrollView>
  );
}

export function SeatLegend() {
  const { t } = useI18n();
  const item = (label: string, state: SeatState) => (
    <Row gap={6} key={label}>
      <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: SEAT_STYLE[state].bg, borderWidth: 1, borderColor: SEAT_STYLE[state].border }} />
      <Text v="caption" color={colors.text2}>
        {label}
      </Text>
    </Row>
  );
  return (
    <Row gap={16} justify="center" style={{ flexWrap: "wrap" }}>
      {item(t("seat.available"), "available")}
      {item(t("seat.selected"), "selected")}
      {item(t("seat.booked"), "booked")}
    </Row>
  );
}

const COACH_HEIGHT = 46;

function CoachDrawing({ color, sleeper }: { color: string; sleeper: boolean }) {
  // Sleepers have fewer, wider windows: one per compartment.
  const windows = sleeper ? [10, 40, 70] : [8, 27, 46, 65, 84];
  return (
    <Svg width="100%" height={COACH_HEIGHT} viewBox="0 0 104 46" preserveAspectRatio="xMidYMid meet">
      <Path d="M8 2h88a7 7 0 0 1 7 7v23H1V9a7 7 0 0 1 7-7z" fill={color} />
      {windows.map((x) => (
        <Rect key={x} x={x} y={10} width={sleeper ? 24 : 12} height={10} rx={2} fill="#fff" />
      ))}
      <Rect x={1} y={25} width={102} height={2.5} fill="#fff" opacity={0.55} />
      {[17, 30, 74, 87].map((x) => (
        <Circle key={x} cx={x} cy={38} r={5} fill={colors.text2} />
      ))}
    </Svg>
  );
}

function Locomotive() {
  return (
    <Svg width={72} height={COACH_HEIGHT} viewBox="0 0 72 46">
      <Path d="M1 2h42c14 0 24 12 28 24v6H1z" fill={colors.vermilion} />
      <Path d="M44 9c8 1 14 7 17 13H44z" fill="#fff" />
      <Rect x={9} y={10} width={12} height={10} rx={2} fill="#fff" />
      <Rect x={26} y={10} width={12} height={10} rx={2} fill="#fff" />
      {[14, 27, 49, 61].map((x) => (
        <Circle key={x} cx={x} cy={38} r={5} fill={colors.text2} />
      ))}
    </Svg>
  );
}

/** The train as the seat-class picker: one coach per class on sale, the locomotive in front. */
export function CoachStrip({
  trainName,
  classes,
  selectedId,
  onSelect,
}: {
  trainName: string;
  classes: SeatClassOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 4 }} accessibilityRole="radiogroup">
      {classes.map((sc) => {
        const id = String(sc.ticketItemId);
        const on = id === selectedId;
        const out = sc.stockAvailable <= 0;
        return (
          <Pressable
            key={id}
            disabled={out}
            onPress={() => onSelect(id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, selected: on, disabled: out }}
            style={{ flex: 1, minWidth: 116, alignItems: "center", paddingBottom: 8, borderBottomWidth: 3, borderBottomColor: on ? colors.navy : "transparent" }}
          >
            <CoachDrawing color={out ? colors.disabled : on ? colors.navy : colors.coachIdle} sleeper={/nằm/i.test(sc.seatClass)} />
            <Text v="smallStrong" color={on ? colors.navy : colors.text} style={{ textAlign: "center" }}>
              {seatClassName(sc.seatClass)}
            </Text>
            <Text v="smallStrong" color={comparePrice(sc) ? colors.vermilion : colors.navy}>
              {formatVndShort(effectivePrice(sc))}
            </Text>
            <Text v="caption" color={!out && sc.stockAvailable <= 10 ? colors.danger : colors.text2}>
              {out ? t("common.soldOut") : t("common.seatsLeft", { n: sc.stockAvailable })}
            </Text>
          </Pressable>
        );
      })}
      <View style={{ alignItems: "center" }}>
        <Locomotive />
        <Text v="smallStrong" color={colors.vermilion}>
          {trainName}
        </Text>
      </View>
    </ScrollView>
  );
}
