import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { api, errorMessage } from "@/lib/api";
import { addDays, formatDateTime, formatLongDay, formatVnd, nextTet, todayIso } from "@/lib/format";
import { colors, navyGradient, radius, shadow } from "@/lib/theme";
import type { Station, StationsResponse, TicketDetailLite } from "@/lib/types";
import { Banner, Button, Divider, Row, Stepper, Text } from "@/components/ui";
import { StationPicker } from "@/components/StationPicker";
import { DatePicker } from "@/components/DatePicker";

const LAST_SEARCH_KEY = "vetautet.lastSearch";
const POPULAR: [string, string][] = [
  ["SGN", "HAN"],
  ["HAN", "SGN"],
  ["SGN", "NTR"],
  ["HAN", "HUE"],
  ["SGN", "DAD"],
  ["HAN", "DAD"],
];

async function fetchStationData(): Promise<{ list: Station[]; saved: string | null }> {
  const res = await api.get<StationsResponse>("/stations");
  const saved = await AsyncStorage.getItem(LAST_SEARCH_KEY).catch(() => null);
  return { list: res.stations ?? [], saved };
}

interface SearchState {
  origin: string;
  destination: string;
  date: string;
  passengers: number;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [stations, setStations] = useState<Station[]>([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState<string | null>(null);
  const [search, setSearch] = useState<SearchState>({ origin: "", destination: "", date: addDays(todayIso(), 1), passengers: 1 });
  const [picker, setPicker] = useState<"origin" | "destination" | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sale, setSale] = useState<{ ticket: TicketDetailLite; started: boolean } | null>(null);

  // Seeds the form from the station list (last search, else Sài Gòn → Hà Nội).
  const applyStations = useCallback((list: Station[], saved: string | null) => {
    const codes = new Set(list.map((s) => s.code));
    setStations(list);
    setStationsError(null);
    setStationsLoading(false);
    if (saved) {
      const s = JSON.parse(saved) as SearchState;
      setSearch((prev) => ({
        origin: codes.has(s.origin) ? s.origin : prev.origin,
        destination: codes.has(s.destination) ? s.destination : prev.destination,
        date: s.date >= todayIso() ? s.date : prev.date,
        passengers: s.passengers || 1,
      }));
    } else if (list.length >= 2) {
      setSearch((prev) => ({
        ...prev,
        origin: codes.has("SGN") ? "SGN" : list[0].code,
        destination: codes.has("HAN") ? "HAN" : list[1].code,
      }));
    }
  }, []);

  const fetchStations = useCallback(
    () =>
      fetchStationData().then(
        ({ list, saved }) => applyStations(list, saved),
        (e) => {
          setStationsError(errorMessage(e));
          setStationsLoading(false);
        },
      ),
    [applyStations],
  );

  const retryStations = () => {
    setStationsLoading(true);
    setStationsError(null);
    void fetchStations();
  };

  useEffect(() => {
    void fetchStations();
    // Current/next flash-sale window for the banner (public catalog).
    api
      .get<{ tickets: TicketDetailLite[] }>("/tickets")
      .then((r) => {
        const now = Date.now();
        const upcoming = (r.tickets ?? [])
          .filter((t) => new Date(t.saleEndTime).getTime() > now && t.priceFlash > 0)
          .sort((a, b) => new Date(a.saleStartTime).getTime() - new Date(b.saleStartTime).getTime());
        const t = upcoming[0];
        setSale(t ? { ticket: t, started: new Date(t.saleStartTime).getTime() <= now } : null);
      })
      .catch(() => setSale(null));
  }, [fetchStations]);

  const byCode = useMemo(() => new Map(stations.map((s) => [s.code, s])), [stations]);
  const origin = byCode.get(search.origin);
  const destination = byCode.get(search.destination);
  const tet = nextTet();
  const popular = POPULAR.filter(([a, b]) => byCode.has(a) && byCode.has(b));

  const submit = () => {
    if (!search.origin || !search.destination) return setFormError("Vui lòng chọn ga đi và ga đến");
    if (search.origin === search.destination) return setFormError("Ga đi và ga đến phải khác nhau");
    setFormError(null);
    void AsyncStorage.setItem(LAST_SEARCH_KEY, JSON.stringify(search)).catch(() => undefined);
    router.push({
      pathname: "/trips",
      params: { origin: search.origin, destination: search.destination, date: search.date, passengers: String(search.passengers) },
    });
  };

  const stationBlock = (label: string, s: Station | undefined, which: "origin" | "destination", alignEnd?: boolean) => (
    <Pressable
      onPress={() => setPicker(which)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${s?.name ?? "chưa chọn"}`}
      style={{ flex: 1, alignItems: alignEnd ? "flex-end" : "flex-start", gap: 2 }}
    >
      <Text v="caption" color={colors.text3}>
        {label}
      </Text>
      <Text v="display" color={s ? colors.navy : colors.text3}>
        {s?.code ?? "---"}
      </Text>
      <Text v="small" color={colors.text2} numberOfLines={1}>
        {s?.name ?? "Chọn ga"}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={navyGradient} style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 72, gap: 14 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text v="small" color={colors.navyLight}>
                {user ? `Xin chào, ${user.username}` : "Xin chào"}
              </Text>
              <Text v="title" color="#fff">
                Về quê ăn Tết thôi!
              </Text>
            </View>
            {!user ? (
              <Pressable onPress={() => router.push("/login")} style={{ backgroundColor: "#ffffff24", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill }}>
                <Text v="smallStrong" color="#fff">
                  Đăng nhập
                </Text>
              </Pressable>
            ) : null}
          </Row>
          {tet ? (
            <Row gap={6} style={{ backgroundColor: colors.gold, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill }}>
              <Ionicons name="time-outline" size={14} color={colors.navy} />
              <Text v="captionStrong" color={colors.navy}>
                {tet.daysLeft === 0 ? `Chúc mừng năm mới ${tet.name}!` : `Còn ${tet.daysLeft} ngày đến Tết ${tet.name}`}
              </Text>
            </Row>
          ) : null}
        </LinearGradient>

        <View style={{ marginTop: -52, paddingHorizontal: 16, gap: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, padding: 16, gap: 14, ...shadow.card }}>
            {stationsError ? (
              <View style={{ gap: 8 }}>
                <Banner message={stationsError} />
                <Button kind="secondary" small title="Thử lại" icon="refresh" onPress={retryStations} />
              </View>
            ) : null}
            <Row gap={8}>
              {stationBlock("Ga đi", origin, "origin")}
              <Pressable
                accessibilityLabel="Đổi chiều ga đi và ga đến"
                onPress={() => setSearch((s) => ({ ...s, origin: s.destination, destination: s.origin }))}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navyLight, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="swap-horizontal" size={20} color={colors.navy} />
              </Pressable>
              {stationBlock("Ga đến", destination, "destination", true)}
            </Row>
            <Divider />
            <Row gap={12} align="stretch">
              <Pressable onPress={() => setDateOpen(true)} style={{ flex: 1.3, flexDirection: "row", gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, alignItems: "center" }}>
                <Ionicons name="calendar-outline" size={20} color={colors.navy} />
                <View style={{ flex: 1 }}>
                  <Text v="caption" color={colors.text3}>
                    Ngày đi
                  </Text>
                  <Text v="bodyStrong" numberOfLines={1}>
                    {formatLongDay(search.date)}
                  </Text>
                </View>
              </Pressable>
              <View style={{ flex: 1, gap: 4, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, justifyContent: "center" }}>
                <Text v="caption" color={colors.text3}>
                  Hành khách
                </Text>
                <Stepper value={search.passengers} max={10} onChange={(n) => setSearch((s) => ({ ...s, passengers: n }))} />
              </View>
            </Row>
            {formError ? <Banner message={formError} /> : null}
            <Button title="Tìm chuyến tàu" icon="search" onPress={submit} disabled={stationsLoading && !stations.length} />
          </View>

          {sale ? (
            <Row gap={12} style={{ backgroundColor: colors.vermilionLight, borderColor: colors.vermilion, borderWidth: 1, borderRadius: radius.lg, padding: 16 }}>
              <View style={{ backgroundColor: colors.vermilion, padding: 10, borderRadius: radius.md }}>
                <Ionicons name="flash" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text v="bodyStrong">{sale.ticket.name}</Text>
                <Text v="small" color={colors.text2}>
                  {sale.started ? `Đang mở bán đến ${formatDateTime(sale.ticket.saleEndTime)}` : `Mở bán ${formatDateTime(sale.ticket.saleStartTime)}`} — Flash Sale từ {formatVnd(sale.ticket.priceFlash)}
                </Text>
              </View>
            </Row>
          ) : null}

          {popular.length ? (
            <View style={{ gap: 12 }}>
              <Text v="heading">Tuyến hot dịp Tết</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {popular.map(([a, b]) => (
                  <Pressable
                    key={a + b}
                    onPress={() => setSearch((s) => ({ ...s, origin: a, destination: b }))}
                    style={{ width: 150, gap: 6, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
                  >
                    <Ionicons name="train-outline" size={22} color={colors.navy} />
                    <Text v="bodyStrong">
                      {a} → {b}
                    </Text>
                    <Text v="caption" color={colors.text2} numberOfLines={1}>
                      {byCode.get(a)?.name} – {byCode.get(b)?.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <StationPicker
        visible={picker !== null}
        title={picker === "origin" ? "Chọn ga đi" : "Chọn ga đến"}
        stations={stations}
        loading={stationsLoading}
        error={stationsError}
        excludeCode={picker === "origin" ? search.destination : search.origin}
        onClose={() => setPicker(null)}
        onSelect={(s) => {
          setSearch((prev) => ({ ...prev, [picker === "origin" ? "origin" : "destination"]: s.code }));
          setPicker(null);
        }}
      />
      {dateOpen ? (
        <DatePicker
          value={search.date}
          origin={search.origin}
          destination={search.destination}
          onSelect={(date) => setSearch((s) => ({ ...s, date }))}
          onClose={() => setDateOpen(false)}
        />
      ) : null}
    </View>
  );
}
