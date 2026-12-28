import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { api, errorMessage, qs } from "@/lib/api";
import { addDays, formatDayMonth, formatLongDay, formatVndShort, seatClassName, todayIso, weekday } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { colors, radius } from "@/lib/theme";
import type { PriceCalendarResponse, TimeOfDay, TripSearchResponse, TripSearchResult, TripSortOption } from "@/lib/types";
import { AppBar, Banner, Button, Chip, EmptyState, Row, Text } from "@/components/ui";
import { NearestDays } from "@/components/NearestDays";
import { TripCard } from "@/components/TripCard";

const PAGE_SIZE = 10;
const SEAT_CLASSES = ["Ghế ngồi mềm", "Giường nằm khoang 6", "Giường nằm khoang 4"];
const TIMES: { value: TimeOfDay; hint: string }[] = [
  { value: "MORNING", hint: "05:00–11:59" },
  { value: "AFTERNOON", hint: "12:00–17:59" },
  { value: "EVENING", hint: "18:00–22:59" },
  { value: "NIGHT", hint: "23:00–04:59" },
];
const PRICES: { key: string; label: MessageKey; min?: number; max?: number }[] = [
  { key: "lt500", label: "trips.price.lt500", max: 500_000 },
  { key: "500-1m", label: "trips.price.mid", min: 500_000, max: 1_000_000 },
  { key: "gt1m", label: "trips.price.gt1m", min: 1_000_000 },
];
const SORTS: { value: TripSortOption | ""; label: MessageKey }[] = [
  { value: "", label: "trips.sort.default" },
  { value: "PRICE_ASC", label: "trips.sort.PRICE_ASC" },
  { value: "PRICE_DESC", label: "trips.sort.PRICE_DESC" },
  { value: "DEPARTURE_ASC", label: "trips.sort.DEPARTURE_ASC" },
  { value: "DURATION_ASC", label: "trips.sort.DURATION_ASC" },
];

interface Filters {
  seatClass: string;
  timeOfDay: TimeOfDay | "";
  price: string;
  sort: TripSortOption | "";
}
const NO_FILTERS: Filters = { seatClass: "", timeOfDay: "", price: "", sort: "" };

interface SearchResult {
  key: string;
  trips: TripSearchResult[];
  total: number;
  page: number;
  error: string | null;
}

export default function TripResultsScreen() {
  const { t } = useI18n();
  const p = useLocalSearchParams<{ origin: string; destination: string; date: string; passengers?: string; pair?: string }>();
  const origin = p.origin ?? "";
  const destination = p.destination ?? "";
  const passengers = p.passengers ?? "1";
  const [date, setDate] = useState(p.date ?? todayIso());
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);

  const [result, setResult] = useState<SearchResult | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [prices, setPrices] = useState<Record<string, number>>({});

  const query = useCallback(
    (pageNo: number) => {
      const pr = PRICES.find((x) => x.key === filters.price);
      return qs({
        origin,
        destination,
        date,
        page: pageNo,
        limit: PAGE_SIZE,
        seatClass: filters.seatClass,
        timeOfDay: filters.timeOfDay,
        minPrice: pr?.min,
        maxPrice: pr?.max,
        sort: filters.sort,
      });
    },
    [origin, destination, date, filters],
  );
  const searchKey = query(1);

  const fetchFirstPage = useCallback(async (key: string): Promise<SearchResult> => {
    try {
      const res = await api.get<TripSearchResponse>(`/trips/search${key}`);
      return { key, trips: res.trips ?? [], total: res.total ?? 0, page: 1, error: null };
    } catch (e) {
      return { key, trips: [], total: 0, page: 1, error: errorMessage(e) };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchFirstPage(searchKey).then((r) => !cancelled && setResult(r));
    return () => {
      cancelled = true;
    };
  }, [searchKey, fetchFirstPage]);

  // Only show results that belong to the current search (no flash of stale trips).
  const fresh = result?.key === searchKey ? result : null;
  const loading = !fresh;
  const trips = fresh?.trips ?? [];
  const total = fresh?.total ?? 0;
  const error = fresh?.error ?? null;

  const refresh = async () => {
    setRefreshing(true);
    const r = await fetchFirstPage(searchKey);
    setResult(r);
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (!fresh || loadingMore || trips.length >= total) return;
    const key = searchKey;
    const nextPage = fresh.page + 1;
    setLoadingMore(true);
    try {
      const res = await api.get<TripSearchResponse>(`/trips/search${query(nextPage)}`);
      setResult((prev) =>
        prev && prev.key === key ? { ...prev, trips: [...prev.trips, ...(res.trips ?? [])], page: nextPage } : prev,
      );
    } catch (e) {
      setResult((prev) => (prev && prev.key === key ? { ...prev, error: errorMessage(e) } : prev));
    } finally {
      setLoadingMore(false);
    }
  };

  // Day strip: 3 days before → 3 days after the chosen date, with the lowest fare per day.
  const days = useMemo(() => {
    const today = todayIso();
    return Array.from({ length: 9 }, (_, i) => addDays(date, i - 3)).filter((d) => d >= today);
  }, [date]);
  useEffect(() => {
    const months = Array.from(new Set(days.map((d) => d.slice(0, 7))));
    let cancelled = false;
    Promise.all(
      months.map((month) =>
        api.get<PriceCalendarResponse>(`/trips/search/price-calendar${qs({ origin, destination, month })}`).catch(() => ({ entries: [] })),
      ),
    ).then((rs) => {
      if (cancelled) return;
      const map: Record<string, number> = {};
      for (const r of rs) for (const e of r.entries ?? []) map[e.date.slice(0, 10)] = e.lowestPrice;
      setPrices(map);
    });
    return () => {
      cancelled = true;
    };
  }, [days, origin, destination]);

  const activeCount = [filters.seatClass, filters.timeOfDay, filters.price].filter(Boolean).length;
  const sortLabel = t(SORTS.find((s) => s.value === filters.sort)?.label ?? "trips.sort.default");

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar
        title={`${origin} → ${destination}`}
        subtitle={t("trips.subtitle", { day: formatLongDay(date), n: passengers })}
        right={
          <Pressable onPress={() => router.back()} style={{ backgroundColor: "#ffffff24", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill }}>
            <Text v="smallStrong" color="#fff">
              {t("trips.edit")}
            </Text>
          </Pressable>
        }
      />
      <View style={{ backgroundColor: colors.surface }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 12, paddingHorizontal: 16 }}>
          {days.map((d) => {
            const on = d === date;
            const price = prices[d];
            return (
              <Pressable
                key={d}
                onPress={() => setDate(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{
                  width: 64,
                  alignItems: "center",
                  gap: 2,
                  paddingVertical: 8,
                  borderRadius: radius.md,
                  backgroundColor: on ? colors.navy : colors.surface,
                  borderWidth: on ? 0 : 1,
                  borderColor: colors.border,
                }}
              >
                <Text v="caption" color={on ? colors.navyLight : colors.text3}>
                  {weekday(d)}
                </Text>
                <Text v="smallStrong" color={on ? "#fff" : colors.text}>
                  {formatDayMonth(d)}
                </Text>
                <Text v="captionStrong" color={on ? colors.gold : price ? colors.success : colors.text3}>
                  {price ? formatVndShort(price) : "–"}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Chip label={activeCount ? t("trips.filterCount", { n: activeCount }) : t("trips.filter")} icon="options-outline" onPress={() => setSheet(true)} />
        {SEAT_CLASSES.map((sc) => (
          <Chip key={sc} label={seatClassName(sc)} active={filters.seatClass === sc} onPress={() => setFilters((f) => ({ ...f, seatClass: f.seatClass === sc ? "" : sc }))} />
        ))}
      </ScrollView>

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={colors.navy} />
        </View>
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(t) => String(t.tripId)}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.navy} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {p.pair ? <Banner kind="info" message={t("pair.choosing", { order: p.pair })} /> : null}
              {error ? <Banner message={error} /> : null}
              {trips.length ? (
                <Row>
                  <Text v="smallStrong" color={colors.text2} style={{ flex: 1 }}>
                    {t("trips.found", { n: total })}
                  </Text>
                  <Pressable onPress={() => setSheet(true)}>
                    <Row gap={4}>
                      <Ionicons name="swap-vertical" size={16} color={colors.navy} />
                      <Text v="smallStrong" color={colors.navy}>
                        {sortLabel}
                      </Text>
                    </Row>
                  </Pressable>
                </Row>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            error ? (
              <Button kind="secondary" title={t("common.retry")} icon="refresh" onPress={refresh} />
            ) : (
              <EmptyState
                title={activeCount ? t("trips.empty") : t("trips.noneOnDay", { day: formatLongDay(date) })}
                description={activeCount ? t("trips.emptyHint") : undefined}
                action={
                  activeCount ? (
                    <Button small kind="secondary" title={t("trips.clearAll")} onPress={() => setFilters(NO_FILTERS)} />
                  ) : (
                    <NearestDays origin={origin} destination={destination} date={date} onPick={setDate} />
                  )
                }
              />
            )
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.navy} style={{ padding: 16 }} /> : undefined}
          renderItem={({ item }) => (
            <TripCard
              trip={item}
              onPress={() =>
                router.push({
                  pathname: "/trips/[tripId]",
                  params: { tripId: String(item.tripId), origin, destination, date, passengers, ...(p.pair ? { pair: p.pair } : {}) },
                })
              }
            />
          )}
        />
      )}

      {sheet ? <FilterSheet value={filters} onClose={() => setSheet(false)} onApply={(f) => setFilters(f)} /> : null}
    </View>
  );
}

function FilterSheet({
  value,
  onClose,
  onApply,
}: {
  value: Filters;
  onClose: () => void;
  onApply: (f: Filters) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  const section = (title: string, children: React.ReactNode) => (
    <View style={{ gap: 10 }}>
      <Text v="smallStrong" color={colors.text2}>
        {title}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable onPress={() => undefined} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 18, paddingBottom: 36 }}>
          <Row>
            <Text v="heading" style={{ flex: 1 }}>
              {t("trips.sheetTitle")}
            </Text>
            <Pressable onPress={() => setDraft(NO_FILTERS)}>
              <Text v="smallStrong" color={colors.vermilion}>
                {t("trips.clear")}
              </Text>
            </Pressable>
          </Row>
          {section(
            t("trips.sort"),
            SORTS.map((s) => <Chip key={s.value || "def"} label={t(s.label)} active={draft.sort === s.value} onPress={() => setDraft((d) => ({ ...d, sort: s.value }))} />),
          )}
          {section(
            t("trips.classFilter"),
            [{ v: "", l: t("trips.all") }, ...SEAT_CLASSES.map((s) => ({ v: s, l: seatClassName(s) }))].map((s) => (
              <Chip key={s.v || "all"} label={s.l} active={draft.seatClass === s.v} onPress={() => setDraft((d) => ({ ...d, seatClass: s.v }))} />
            )),
          )}
          {section(
            t("trips.time"),
            TIMES.map((time) => (
              <Chip key={time.value} label={`${t(`trips.time.${time.value}`)} · ${time.hint}`} active={draft.timeOfDay === time.value} onPress={() => setDraft((d) => ({ ...d, timeOfDay: d.timeOfDay === time.value ? "" : time.value }))} />
            )),
          )}
          {section(
            t("trips.price"),
            PRICES.map((pr) => (
              <Chip key={pr.key} label={t(pr.label)} active={draft.price === pr.key} onPress={() => setDraft((d) => ({ ...d, price: d.price === pr.key ? "" : pr.key }))} />
            )),
          )}
          <Button
            title={t("trips.apply")}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
