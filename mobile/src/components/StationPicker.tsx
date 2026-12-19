import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "@/lib/theme";
import type { Station } from "@/lib/types";
import { Banner, Loading, Row, Text } from "./ui";

/** Strips Vietnamese diacritics so "ha noi" matches "Hà Nội". */
function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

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
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const f = fold(q.trim());
    return stations
      .filter((s) => s.code !== excludeCode)
      .filter((s) => !f || fold(`${s.name} ${s.code} ${s.region}`).includes(f));
  }, [stations, q, excludeCode]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 12 }}>
        <Row style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text v="heading" style={{ flex: 1 }}>
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Đóng">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </Row>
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
            placeholder="Tìm theo tên ga, mã ga, tỉnh…"
            placeholderTextColor={colors.text3}
            style={{ flex: 1, fontSize: 15, color: colors.text }}
          />
        </View>
        {error ? (
          <View style={{ padding: 16 }}>
            <Banner message={error} />
          </View>
        ) : null}
        {loading ? (
          <Loading label="Đang tải danh sách ga…" />
        ) : (
          <FlatList
            data={list}
            keyExtractor={(s) => String(s.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={
              <Text v="small" color={colors.text3} style={{ textAlign: "center", padding: 24 }}>
                Không tìm thấy ga phù hợp
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onSelect(item);
                  setQ("");
                }}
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
                  <Text v="bodyStrong">{item.name}</Text>
                  {item.region ? (
                    <Text v="caption" color={colors.text3}>
                      {item.region}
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
