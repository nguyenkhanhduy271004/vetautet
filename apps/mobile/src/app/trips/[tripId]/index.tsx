import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { useBooking } from "@/context/booking";
import { api, ApiError, errorMessage } from "@/lib/api";
import { effectivePrice, formatDayMonth, formatTime, formatVnd, promotionApplies, seatClassName, weekday } from "@/lib/format";
import { splitSeat } from "@/lib/seat-layout";
import { colors } from "@/lib/theme";
import type { SeatClassOption, SeatInfo, SeatMapResponse, TripSearchResult } from "@/lib/types";
import { AppBar, Banner, BookingStepper, BottomBar, Button, Card, EmptyState, Loading, Row, Segmented, Stepper, Text } from "@/components/ui";
import { SeatWatchCard } from "@/components/SeatWatchCard";
import { CoachStrip, SeatLegend, SeatMap } from "@/components/SeatMap";

type Mode = "manual" | "auto";
const MAX_PER_ORDER = 10;

export default function SeatSelectionScreen() {
  const { t } = useI18n();
  const p = useLocalSearchParams<{ tripId: string; passengers?: string; ticketItemId?: string; pair?: string }>();
  const tripId = p.tripId;
  const { status } = useAuth();
  const { setDraft, seatRefreshKey } = useBooking();

  const [trip, setTrip] = useState<TripSearchResult | null>(null);
  const [tripError, setTripError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [classId, setClassId] = useState<string | null>(null);
  const [requestedQty, setQuantity] = useState(() => Math.max(1, Number(p.passengers) || 1));
  const [mode, setMode] = useState<Mode>("manual");
  const [picked, setPicked] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [seatData, setSeatData] = useState<{ key: string; classId: string; seats: SeatInfo[] | null; error: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<TripSearchResult>(`/trips/${encodeURIComponent(tripId)}`)
      .then((t) => {
        if (cancelled) return;
        setTrip(t);
        // A promotion links to one seat class; otherwise start on the cheapest that still has seats.
        const first =
          t.seatClasses.find((s) => String(s.ticketItemId) === p.ticketItemId && s.stockAvailable > 0) ??
          t.seatClasses.filter((s) => s.stockAvailable > 0).sort((a, b) => effectivePrice(a) - effectivePrice(b))[0] ?? t.seatClasses[0];
        // Loaded again after a refused order: the customer's choice stays while it can still be bought.
        setClassId((chosen) =>
          t.seatClasses.some((s) => String(s.ticketItemId) === chosen && s.stockAvailable > 0) ? chosen : first ? String(first.ticketItemId) : null,
        );
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && (e.statusCode === 404 || e.statusCode === 400)) setNotFound(true);
        else setTripError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [tripId, p.ticketItemId, seatRefreshKey]);

  const seatClass: SeatClassOption | null = useMemo(
    () => trip?.seatClasses.find((s) => String(s.ticketItemId) === classId) ?? null,
    [trip, classId],
  );
  const maxQty = seatClass ? Math.max(1, Math.min(MAX_PER_ORDER, seatClass.stockAvailable)) : 1;
  const quantity = Math.min(requestedQty, maxQty);

  // Live seat map; re-fetched on class change, manual refresh, or after an order lost a seat.
  const seatKey = `${classId}:${reload}:${seatRefreshKey}`;
  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    api
      .get<SeatMapResponse>(`/tickets/${classId}/seats`)
      .then((res) => !cancelled && setSeatData({ key: seatKey, classId, seats: res.seats ?? [], error: null }))
      .catch((e) => !cancelled && setSeatData({ key: seatKey, classId, seats: null, error: errorMessage(e) }));
    return () => {
      cancelled = true;
    };
  }, [classId, seatKey]);

  // Keep showing the previous map of the same class while it refreshes.
  const current = seatData && seatData.classId === classId ? seatData : null;
  const seats = current?.seats ?? null;
  const seatsError = current?.error ?? null;
  const seatsLoading = seatData?.key !== seatKey;
  const freeSet = useMemo(() => new Set((seats ?? []).filter((s) => s.available).map((s) => s.seatNumber)), [seats]);
  const freeCount = freeSet.size;
  const noMap = seats !== null && seats.length === 0;
  const autoAssign = mode === "auto" || noMap || !!seatsError;

  // Picks someone else just took drop out; extra picks beyond the quantity are ignored.
  const lost = seats ? picked.filter((n) => !freeSet.has(n)) : [];
  const selected = (seats ? picked.filter((n) => freeSet.has(n)) : picked).slice(0, quantity);
  const lostHint = lost.length
    ? t("seat.lost", { seats: lost.join(", ") })
    : null;

  const selectClass = (id: string) => {
    setClassId(id);
    setPicked([]);
    setHint(null);
  };

  const toggleSeat = useCallback(
    (n: string) => {
      if (selected.includes(n)) {
        setHint(null);
        setPicked(selected.filter((x) => x !== n));
      } else if (selected.length >= quantity) {
        setHint(t("seat.full", { n: quantity }));
      } else {
        setHint(null);
        setPicked([...selected, n]);
      }
    },
    [selected, quantity, t],
  );

  const className = seatClass ? seatClassName(seatClass.seatClass) : t("seat.map");
  const coach = seats?.length ? splitSeat(seats[0].seatNumber).coach : "";
  const coachTitle = coach ? t("seat.coach", { coach, class: className }) : className;
  const price = seatClass ? effectivePrice(seatClass, quantity) : 0;
  const total = price * quantity;
  const ready = !!seatClass && seatClass.stockAvailable > 0 && (autoAssign || selected.length === quantity);

  const next = () => {
    if (!trip || !seatClass) return;
    if (!ready) {
      setHint(t("seat.needMore", { n: quantity, picked: selected.length }));
      return;
    }
    setDraft({ trip, seatClass, quantity, seats: autoAssign ? [] : selected, autoAssign, pairedWith: p.pair });
    const target = `/trips/${tripId}/passengers`;
    if (status !== "authenticated") router.push({ pathname: "/login", params: { returnTo: target } });
    else router.push({ pathname: "/trips/[tripId]/passengers", params: { tripId } });
  };

  if (notFound)
    return (
      <View style={{ flex: 1 }}>
        <AppBar title={t("seat.notFound")} />
        <EmptyState
          title={t("seat.notFound")}
          description={t("seat.notFoundHint")}
          action={<Button small kind="secondary" title={t("seat.backToResults")} onPress={() => router.back()} />}
        />
      </View>
    );
  if (!trip)
    return (
      <View style={{ flex: 1 }}>
        <AppBar title={t("step.seat")} />
        {tripError ? (
          <View style={{ padding: 16 }}>
            <Banner message={tripError} />
          </View>
        ) : (
          <Loading label={t("seat.loadingTrip")} />
        )}
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar
        title={`${trip.trainName} · ${trip.originName} → ${trip.destinationName}`}
        subtitle={`${formatTime(trip.departureTime)} ${weekday(trip.departureTime)} ${formatDayMonth(trip.departureTime)} → ${formatTime(trip.arrivalTime)} ${weekday(trip.arrivalTime)} ${formatDayMonth(trip.arrivalTime)}`}
      />
      <BookingStepper active={1} />
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingTop: 12 }}>
          <CoachStrip trainName={trip.trainName} classes={trip.seatClasses} selectedId={classId} onSelect={selectClass} />
        </View>
        <View style={{ padding: 16, gap: 14 }}>
        {p.pair ? <Banner kind="info" message={t("pair.choosing", { order: p.pair })} /> : null}
        {seatClass ? (
          <Card>
            <Row>
              <View style={{ flex: 1 }}>
                <Text v="bodyStrong">{t("seat.quantity")}</Text>
                <Text v="caption" color={colors.text3}>
                  {t("seat.max", { n: maxQty, class: seatClassName(seatClass.seatClass) })}
                </Text>
              </View>
              <Stepper value={quantity} max={maxQty} onChange={setQuantity} />
            </Row>
            {seatClass.promotionTicketsLeft ? (
              <Text v="caption" color={promotionApplies(seatClass, quantity) ? colors.text2 : colors.danger}>
                {t(promotionApplies(seatClass, quantity) ? "seat.promoLeft" : "seat.promoNotEnough", { n: seatClass.promotionTicketsLeft })}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <SeatWatchCard trip={trip} />

        <Segmented<Mode>
          value={autoAssign && mode === "manual" ? "auto" : mode}
          onChange={(m) => {
            setMode(m);
            setHint(null);
          }}
          options={[
            { value: "manual", label: t("seat.manual") },
            { value: "auto", label: t("seat.auto") },
          ]}
        />

        {hint || lostHint ? <Banner kind="warning" message={(hint ?? lostHint) as string} /> : null}

        <Card>
          <Row>
            <Text v="bodyStrong" style={{ flex: 1 }}>
              {coachTitle}
            </Text>
            {seats ? (
              <Text v="captionStrong" color={freeCount ? colors.success : colors.danger}>
                {t("seat.free", { free: freeCount, total: seats.length })}
              </Text>
            ) : null}
            <Pressable onPress={() => setReload((k) => k + 1)} hitSlop={10} accessibilityLabel={t("seat.refresh")}>
              <Ionicons name="refresh" size={18} color={colors.navy} />
            </Pressable>
          </Row>
          {seatsLoading && !seats ? (
            <Loading label={t("seat.loadingMap")} />
          ) : seatsError ? (
            <Banner kind="warning" message={t("seat.mapError", { error: seatsError })} />
          ) : noMap ? (
            <Banner kind="info" message={t("seat.noMap", { n: quantity })} />
          ) : mode === "auto" ? (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
              <Text v="bodyStrong">{t("seat.autoTitle")}</Text>
              <Text v="small" color={colors.text2} style={{ textAlign: "center" }}>
                {t("seat.autoHint", { n: quantity })}
              </Text>
              <Button small kind="secondary" title={t("seat.toManual")} onPress={() => setMode("manual")} />
            </View>
          ) : seats ? (
            <>
              <SeatLegend />
              {/khoang/i.test(seatClass?.seatClass ?? "") ? (
                <Text v="caption" color={colors.text2} style={{ textAlign: "center" }}>
                  {t("seat.tierHint")}
                </Text>
              ) : null}
              {freeCount < quantity ? (
                <Banner message={t("seat.tooFew", { free: freeCount, n: quantity })} />
              ) : null}
              <SeatMap seats={seats} seatClass={seatClass?.seatClass ?? ""} selected={selected} onToggle={toggleSeat} />
            </>
          ) : null}
        </Card>
        </View>
      </ScrollView>

      <BottomBar>
        <Row>
          <View style={{ flex: 1 }}>
            <Text v="captionStrong" color={ready ? colors.success : colors.text3}>
              {autoAssign ? t("seat.autoSummary", { n: quantity }) : `${t("seat.picked", { picked: selected.length, n: quantity })}${selected.length ? ` · ${t("common.seat", { seats: selected.join(", ") })}` : ""}`}
            </Text>
            <Text v="price" color={colors.vermilion}>
              {formatVnd(total)}
            </Text>
          </View>
          <Text v="caption" color={colors.text3}>
            {formatVnd(price)} × {quantity}
          </Text>
        </Row>
        <Button title={t("seat.next")} onPress={next} disabled={!seatClass || seatClass.stockAvailable <= 0} />
      </BottomBar>
    </View>
  );
}
