import { memo } from "react";
import { Platform, useWindowDimensions, View, type ViewProps } from "react-native";
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useI18n } from "@/context/i18n";
import { nearestStation, railwayBetween, toPoints } from "@/lib/stations";
import { colors } from "@/lib/theme";
import type { Station } from "@/lib/types";
import { ARCHIPELAGOS, MAP_HEIGHT, MAP_WIDTH, PROVINCES, RAILWAY, STATION_PLACES, type Province } from "@/lib/vietnam-map";
import { Text } from "./ui";

const isWeb = Platform.OS === "web";
const FONT = isWeb ? "system-ui, sans-serif" : undefined;
const byId = new Map(PROVINCES.map((p) => [p.id, p]));

/** The 63 provinces with the line, the stations on sale and the chosen route. */
export const VietnamMap = memo(function VietnamMap({
  stations,
  origin,
  destination,
  selected,
  height: maxHeight,
  onSelect,
}: {
  stations: Station[];
  origin?: string;
  destination?: string;
  selected: Province | null;
  height: number;
  onSelect: (p: Province) => void;
}) {
  const { t } = useI18n();
  // Never wider than the card it sits in (16 screen + 16 card padding on each side).
  const height = Math.min(maxHeight, ((useWindowDimensions().width - 64) * MAP_HEIGHT) / MAP_WIDTH);
  const pins = stations.filter((s) => STATION_PLACES[s.code]);
  const served = new Set(pins.map((s) => STATION_PLACES[s.code].province));
  const route = origin && destination ? railwayBetween(origin, destination) : null;

  // react-native-svg's onPress makes React DOM log errors on the web preview, so there one click
  // handler on the wrapper reads the id of the path under the pointer.
  const webPress = isWeb
    ? ({
        onClick: (e: { target: { id?: string } }) => {
          const p = byId.get(e.target.id ?? "");
          if (p) onSelect(p);
        },
      } as unknown as ViewProps)
    : null;

  return (
    <View {...webPress} accessible accessibilityRole="image" accessibilityLabel={t("map.label")} style={{ alignItems: "center" }}>
      <Svg width={(height * MAP_WIDTH) / MAP_HEIGHT} height={height} viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}>
        {PROVINCES.map((p) => (
          <Path
            key={p.id}
            d={p.d}
            fill={p.id === selected?.id ? colors.gold : served.has(p.id) ? colors.mapServed : colors.mapLand}
            stroke="#fff"
            strokeWidth={0.8}
            {...(isWeb ? { id: p.id } : { onPress: () => onSelect(p) })}
          />
        ))}
        {ARCHIPELAGOS.map(({ name, box: [x, y, w, h], islands }) => (
          <G key={name}>
            <Rect x={x} y={y} width={w} height={h} rx={4} fill="none" stroke={colors.disabled} />
            {islands.map(([cx, cy], i) => (
              <Circle key={i} cx={cx} cy={cy} r={1.8} fill={colors.navy} />
            ))}
            <SvgText x={x + w / 2} y={y - 5} fontSize={12} fontFamily={FONT} fill={colors.text2} textAnchor="middle">
              {name}
            </SvgText>
          </G>
        ))}
        <Polyline points={toPoints(RAILWAY)} fill="none" stroke={colors.navy} strokeWidth={1.6} strokeDasharray="4 3" pointerEvents="none" />
        {route ? <Polyline points={toPoints(route)} fill="none" stroke={colors.vermilion} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" /> : null}
        {pins.map((s) => {
          const { x, y } = STATION_PLACES[s.code];
          const on = s.code === origin || s.code === destination;
          const label = { x: x + 10, y: y + 5, fontSize: 14, fontFamily: FONT, fontWeight: "600" as const };
          return (
            <G key={s.code} pointerEvents="none">
              <Circle cx={x} cy={y} r={on ? 6 : 5} fill={on ? colors.vermilion : "#fff"} stroke={on ? "#fff" : colors.navy} strokeWidth={2} />
              <SvgText {...label} fill="#fff" stroke="#fff" strokeWidth={3.5} strokeLinejoin="round">
                {s.name}
              </SvgText>
              <SvgText {...label} fill={on ? colors.vermilion : colors.navy}>
                {s.name}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
});

/** What the tapped province means for the trip: its station, or the closest one. */
export function ProvinceSummary({ province, stations }: { province: Province | null; stations: Station[] }) {
  const { t } = useI18n();
  if (!province)
    return (
      <Text v="small" color={colors.text2}>
        {t("map.hint")}
      </Text>
    );
  const near = nearestStation(province, stations);
  return (
    <View>
      <Text v="bodyStrong">{province.name}</Text>
      <Text v="small" color={colors.text2}>
        {!near ? t("map.noStation") : near.inside ? t("map.inside", { station: near.station.name }) : t("map.nearest", { station: near.station.name, km: near.km })}
      </Text>
    </View>
  );
}
