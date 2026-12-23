import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { api, errorMessage } from "@/lib/api";
import { addDays, formatLongDay, nextTet, todayIso } from "@/lib/format";
import { colors, navyGradient, radius, shadow } from "@/lib/theme";
import { nearestStation } from "@/lib/stations";
import type { HomeResponse, Promotion, Station } from "@/lib/types";
import type { Province } from "@/lib/vietnam-map";
import { Banner, Button, Divider, Row, Stepper, Text } from "@/components/ui";
import { PromotionCard } from "@/components/PromotionCard";
import { StationPicker } from "@/components/StationPicker";
import { DatePicker } from "@/components/DatePicker";
import { ProvinceSummary, VietnamMap } from "@/components/VietnamMap";

const LAST_SEARCH_KEY = "vetautet.lastSearch";
const POPULAR: [string, string][] = [
  ["SGN", "HAN"],
  ["HAN", "SGN"],
  ["SGN", "NTR"],
  ["HAN", "HUE"],
  ["SGN", "DAD"],
  ["HAN", "DAD"],
];

async function fetchHome(): Promise<{ home: HomeResponse; saved: string | null }> {
  const home = await api.get<HomeResponse>("/home");
  const saved = await AsyncStorage.getItem(LAST_SEARCH_KEY).catch(() => null);
  return { home, saved };
}

interface SearchState {
  origin: string;
  destination: string;
  date: string;
  passengers: number;
}

export default function HomeScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [stations, setStations] = useState<Station[]>([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState<string | null>(null);
  const [search, setSearch] = useState<SearchState>({ origin: "", destination: "", date: addDays(todayIso(), 1), passengers: 1 });
  const [picker, setPicker] = useState<"origin" | "destination" | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [province, setProvince] = useState<Province | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);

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
      fetchHome().then(
        ({ home, saved }) => {
          applyStations(home.stations, saved);
          setPromotions(home.promotions);
        },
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
  }, [fetchStations]);

  const refreshPromotions = useCallback(() => {
    api
      .get<HomeResponse>("/home")
      .then((r) => setPromotions(r.promotions))
      .catch(() => undefined);
  }, []);

  const byCode = useMemo(() => new Map(stations.map((s) => [s.code, s])), [stations]);
  const origin = byCode.get(search.origin);
  const destination = byCode.get(search.destination);
  const near = province ? nearestStation(province, stations) : null;
  const tet = nextTet();
  const popular = POPULAR.filter(([a, b]) => byCode.has(a) && byCode.has(b));

  const submit = () => {
    if (!search.origin || !search.destination) return setFormError(t("home.needStations"));
    if (search.origin === search.destination) return setFormError(t("home.sameStation"));
    setFormError(null);
    void AsyncStorage.setItem(LAST_SEARCH_KEY, JSON.stringify(search)).catch(() => undefined);
    router.push({
      pathname: "/trips",
      params: { origin: search.origin, destination: search.destination, date: search.date, passengers: String(search.passengers) },
    });
  };

  /** Sets one end of the trip from the map; taking the other end's station swaps the two. */
  const setEnd = (end: "origin" | "destination", code: string) => {
    const other = end === "origin" ? "destination" : "origin";
    setSearch((s) => ({ ...s, [end]: code, [other]: s[other] === code ? s[end] : s[other] }));
    setFormError(null);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const stationBlock = (label: string, s: Station | undefined, which: "origin" | "destination", alignEnd?: boolean) => (
    <Pressable
      onPress={() => setPicker(which)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${s?.name ?? t("home.notChosen")}`}
      style={{ flex: 1, alignItems: alignEnd ? "flex-end" : "flex-start", gap: 2 }}
    >
      <Text v="caption" color={colors.text3}>
        {label}
      </Text>
      <Text v="display" color={s ? colors.navy : colors.text3}>
        {s?.code ?? "---"}
      </Text>
      <Text v="small" color={colors.text2} numberOfLines={1}>
        {s?.name ?? t("home.chooseStation")}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={navyGradient} style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 72, gap: 14 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Text v="small" color={colors.navyLight}>
                {user ? t("home.helloName", { name: user.username }) : t("home.hello")}
              </Text>
              <Text v="title" color="#fff">
                {t("home.title")}
              </Text>
            </View>
            {!user ? (
              <Pressable onPress={() => router.push("/login")} style={{ backgroundColor: "#ffffff24", paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill }}>
                <Text v="smallStrong" color="#fff">
                  {t("common.login")}
                </Text>
              </Pressable>
            ) : null}
          </Row>
          {tet ? (
            <Row gap={6} style={{ backgroundColor: colors.gold, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill }}>
              <Ionicons name="time-outline" size={14} color={colors.navy} />
              <Text v="captionStrong" color={colors.navy}>
                {t(tet.daysLeft === 0 ? "home.tetToday" : "home.tetCountdown", { days: tet.daysLeft, name: tet.name, year: tet.date.slice(0, 4) })}
              </Text>
            </Row>
          ) : null}
        </LinearGradient>

        <View style={{ marginTop: -52, paddingHorizontal: 16, gap: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, padding: 16, gap: 14, ...shadow.card }}>
            {stationsError ? (
              <View style={{ gap: 8 }}>
                <Banner message={stationsError} />
                <Button kind="secondary" small title={t("common.retry")} icon="refresh" onPress={retryStations} />
              </View>
            ) : null}
            <Row gap={8}>
              {stationBlock(t("home.from"), origin, "origin")}
              <Pressable
                accessibilityLabel={t("home.swap")}
                onPress={() => setSearch((s) => ({ ...s, origin: s.destination, destination: s.origin }))}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navyLight, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="swap-horizontal" size={20} color={colors.navy} />
              </Pressable>
              {stationBlock(t("home.to"), destination, "destination", true)}
            </Row>
            <Divider />
            <Row gap={12} align="stretch">
              <Pressable onPress={() => setDateOpen(true)} style={{ flex: 1.3, flexDirection: "row", gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, alignItems: "center" }}>
                <Ionicons name="calendar-outline" size={20} color={colors.navy} />
                <View style={{ flex: 1 }}>
                  <Text v="caption" color={colors.text3}>
                    {t("home.date")}
                  </Text>
                  <Text v="bodyStrong" numberOfLines={1}>
                    {formatLongDay(search.date)}
                  </Text>
                </View>
              </Pressable>
              <View style={{ flex: 1, gap: 4, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, justifyContent: "center" }}>
                <Text v="caption" color={colors.text3}>
                  {t("common.passengers")}
                </Text>
                <Stepper value={search.passengers} max={10} onChange={(n) => setSearch((s) => ({ ...s, passengers: n }))} />
              </View>
            </Row>
            {formError ? <Banner message={formError} /> : null}
            <Button title={t("home.search")} icon="search" onPress={submit} disabled={stationsLoading && !stations.length} />
          </View>

          {promotions.map((p) => (
            <PromotionCard key={p.id} promotion={p} passengers={search.passengers} onEnd={refreshPromotions} />
          ))}

          {popular.length ? (
            <View style={{ gap: 12 }}>
              <Text v="heading">{t("home.popular")}</Text>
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

          {stations.length ? (
            <View style={{ gap: 12 }}>
              <Text v="heading">{t("map.title")}</Text>
              <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, gap: 16 }}>
                <View style={{ minHeight: 92, gap: 10 }}>
                  <ProvinceSummary province={province} stations={stations} />
                  {near ? (
                    <Row>
                      <Button small kind="secondary" title={t("map.setFrom", { station: near.station.name })} onPress={() => setEnd("origin", near.station.code)} />
                      <Button small kind="secondary" title={t("map.setTo", { station: near.station.name })} onPress={() => setEnd("destination", near.station.code)} />
                    </Row>
                  ) : null}
                </View>
                <VietnamMap stations={stations} origin={search.origin} destination={search.destination} selected={province} onSelect={setProvince} height={500} />
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <StationPicker
        visible={picker !== null}
        title={picker === "origin" ? t("home.chooseFrom") : t("home.chooseTo")}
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
