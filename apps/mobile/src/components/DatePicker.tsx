import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { api, qs } from "@/lib/api";
import { formatMonth, formatVndShort, toIsoDay, todayIso, weekdayHeaders } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { PriceCalendarResponse } from "@/lib/types";
import { Button, Row, Text } from "./ui";

/** Month calendar with the lowest fare per day (GET /trips/search/price-calendar). Mount it only while open. */
export function DatePicker({
  value,
  origin,
  destination,
  onSelect,
  onClose,
}: {
  value: string;
  origin?: string;
  destination?: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [month, setMonth] = useState(() => value.slice(0, 7));
  const [prices, setPrices] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!origin || !destination) return;
    let cancelled = false;
    api
      .get<PriceCalendarResponse>(`/trips/search/price-calendar${qs({ origin, destination, month })}`)
      .then((r) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const e of r.entries ?? []) map[e.date.slice(0, 10)] = e.lowestPrice;
        setPrices(map);
      })
      .catch(() => !cancelled && setPrices({}));
    return () => {
      cancelled = true;
    };
  }, [origin, destination, month]);

  const cells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const days = new Date(y, m, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d++) out.push(toIsoDay(new Date(y, m - 1, d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const today = todayIso();
  const canGoBack = month > today.slice(0, 7);
  const hasPrices = Object.keys(prices).length > 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12, paddingBottom: 32 }}
        >
          <Row>
            <Pressable disabled={!canGoBack} onPress={() => shift(-1)} hitSlop={12} style={{ opacity: canGoBack ? 1 : 0.3 }}>
              <Ionicons name="chevron-back" size={22} color={colors.navy} />
            </Pressable>
            <Text v="heading" style={{ flex: 1, textAlign: "center" }}>
              {formatMonth(month)}
            </Text>
            <Pressable onPress={() => shift(1)} hitSlop={12}>
              <Ionicons name="chevron-forward" size={22} color={colors.navy} />
            </Pressable>
          </Row>
          {hasPrices ? (
            <Text v="caption" color={colors.text3} style={{ textAlign: "center" }}>
              {t("calendar.lowest")}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row" }}>
            {weekdayHeaders().map((w) => (
              <Text key={w} v="captionStrong" color={colors.text3} style={{ flex: 1, textAlign: "center" }}>
                {w}
              </Text>
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((iso, i) => {
              if (!iso) return <View key={i} style={{ width: `${100 / 7}%`, height: 52 }} />;
              const past = iso < today;
              const on = iso === value;
              const price = prices[iso];
              return (
                <Pressable
                  key={iso}
                  disabled={past}
                  onPress={() => {
                    onSelect(iso);
                    onClose();
                  }}
                  style={{ width: `${100 / 7}%`, height: 52, padding: 2 }}
                >
                  <View
                    style={{
                      flex: 1,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: on ? colors.navy : "transparent",
                      opacity: past ? 0.3 : 1,
                    }}
                  >
                    <Text v="smallStrong" color={on ? "#fff" : colors.text}>
                      {Number(iso.slice(8))}
                    </Text>
                    {price ? (
                      <Text v="caption" color={on ? colors.gold : colors.success} style={{ fontSize: 9, lineHeight: 11 }}>
                        {formatVndShort(price)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Button kind="secondary" title={t("common.close")} onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
