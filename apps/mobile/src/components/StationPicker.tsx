import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { colors, radius } from "@/lib/theme";
import { findProvinces, fold, nearestStation } from "@/lib/stations";
import type { Station } from "@/lib/types";
import type { Province } from "@/lib/vietnam-map";
import { Banner, Button, Loading, Row, Segmented, Text } from "./ui";
import { ProvinceSummary, VietnamMap } from "./VietnamMap";

type Mode = "list" | "map";
type Item = { key: string; station: Station; province?: { name: string; hint: string } };

export function StationPicker({
  visible,
  title,
  stations,
  loading,
  error,
  excludeCode,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  stations: Station[];
  loading: boolean;
  error: string | null;
  excludeCode?: string;
  onSelect: (s: Station) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("list");
  const [province, setProvince] = useState<Province | null>(null);
  const { height } = useWindowDimensions();
  // Stations by name, code or region first, then provinces with the station that serves them.
  const list = useMemo<Item[]>(() => {
    const f = fold(q.trim());
    const matches = stations
      .filter((s) => s.code !== excludeCode)
      .filter((s) => !f || fold(`${s.name} ${s.code} ${s.region}`).includes(f));
    const listed = new Set(matches.map((s) => s.code));
    const byProvince = findProvinces(q).flatMap((p): Item[] => {
      const near = nearestStation(p, stations);
      if (!near || (near.inside && listed.has(near.station.code))) return [];
      const { station, inside, km } = near;
      const hint = station.code === excludeCode ? t("station.otherEnd", { station: station.name }) : inside ? t("map.inside", { station: station.name }) : t("map.nearest", { station: station.name, km });
      return [{ key: p.id, station, province: { name: p.name, hint } }];
    });
    return [...matches.map((station) => ({ key: station.code, station })), ...byProvince];
  }, [stations, q, excludeCode, t]);

  const near = province ? nearestStation(province, stations) : null;
  const taken = near?.station.code === excludeCode;
  const choose = (s: Station) => {
    onSelect(s);
    setQ("");
    setProvince(null);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 12 }}>
        <Row style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text v="heading" style={{ flex: 1 }}>
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t("common.close")}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </Row>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: "list", label: t("station.list") },
              { value: "map", label: t("station.map") },
            ]}
          />
        </View>
        {mode === "list" ? (
        <View
          style={{
            marginHorizontal: 16,
            marginBottom: 8,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 12,
            height: 46,
          }}
        >
          <Ionicons name="search" size={18} color={colors.text3} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder={t("station.search")}
            placeholderTextColor={colors.text3}
            style={{ flex: 1, fontSize: 15, color: colors.text }}
          />
        </View>
        ) : null}
        {error ? (
          <View style={{ padding: 16 }}>
            <Banner message={error} />
          </View>
        ) : null}
        {loading ? (
          <Loading label={t("station.loading")} />
        ) : mode === "map" ? (
          <>
            <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
              <VietnamMap stations={stations} origin={excludeCode} selected={province} onSelect={setProvince} height={Math.min(560, Math.max(380, height - 320))} />
            </ScrollView>
            <View style={{ gap: 12, padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
              <ProvinceSummary province={province} stations={stations} />
              {near ? (
                <Button disabled={taken} title={t(taken ? "station.otherEnd" : "station.pick", { station: near.station.name })} onPress={() => choose(near.station)} />
              ) : null}
            </View>
          </>
        ) : (
          <FlatList
            data={list}
            keyExtractor={(i) => i.key}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={
              <Text v="small" color={colors.text3} style={{ textAlign: "center", padding: 24 }}>
                {t("station.none")}
              </Text>
            }
            renderItem={({ item: { station: item, province: match } }) => (
              <Pressable
                disabled={item.code === excludeCode}
                onPress={() => choose(item)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: pressed ? colors.navyLight : "transparent",
                })}
              >
                <View
                  style={{
                    width: 48,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: colors.navyLight,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text v="smallStrong" color={colors.navy}>
                    {item.code}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text v="bodyStrong">{match?.name ?? item.name}</Text>
                  {match || item.region ? (
                    <Text v="caption" color={colors.text3}>
                      {match?.hint ?? item.region}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}
