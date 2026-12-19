import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { useBooking } from "@/context/booking";
import { api, ApiError, errorMessage } from "@/lib/api";
import { effectivePrice, formatDayMonth, formatTime, formatVnd, formatVndShort, isFlash, weekday } from "@/lib/format";
import { colors, radius } from "@/lib/theme";
import type { SeatClassOption, SeatInfo, SeatMapResponse, TripSearchResult } from "@/lib/types";
import { AppBar, Banner, BookingStepper, BottomBar, Button, Card, EmptyState, Loading, Row, Segmented, Stepper, Text } from "@/components/ui";
import { SeatLegend, SeatMap } from "@/components/SeatMap";

type Mode = "manual" | "auto";
const MAX_PER_ORDER = 10;

export default function SeatSelectionScreen() {
  const p = useLocalSearchParams<{ tripId: string; passengers?: string }>();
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
        const first =
          t.seatClasses.filter((s) => s.stockAvailable > 0).sort((a, b) => effectivePrice(a) - effectivePrice(b))[0] ?? t.seatClasses[0];
        setClassId(first ? String(first.ticketItemId) : null);
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && (e.statusCode === 404 || e.statusCode === 400)) setNotFound(true);
        else setTripError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [tripId]);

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
    ? `Ghế ${lost.join(", ")} vừa được hành khách khác đặt. Vui lòng chọn lại hoặc để hệ thống tự chọn.`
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
        setHint(`Đã chọn đủ ${quantity}/${quantity} ghế. Nhấn vào ghế đang chọn để bỏ chọn trước khi đổi.`);
      } else {
        setHint(null);
        setPicked([...selected, n]);
      }
    },
    [selected, quantity],
  );

  const price = seatClass ? effectivePrice(seatClass) : 0;
  const total = price * quantity;
  const ready = !!seatClass && seatClass.stockAvailable > 0 && (autoAssign || selected.length === quantity);

  const next = () => {
    if (!trip || !seatClass) return;
    if (!ready) {
      setHint(`Vui lòng chọn đủ ${quantity} ghế (đã chọn ${selected.length}/${quantity}) hoặc để hệ thống tự chọn chỗ.`);
      return;
    }
    setDraft({ trip, seatClass, quantity, seats: autoAssign ? [] : selected, autoAssign });
    const target = `/trips/${tripId}/passengers`;
    if (status !== "authenticated") router.push({ pathname: "/login", params: { returnTo: target } });
    else router.push({ pathname: "/trips/[tripId]/passengers", params: { tripId } });
  };

  if (notFound)
    return (
      <View style={{ flex: 1 }}>
        <AppBar title="Không tìm thấy chuyến tàu" />
        <EmptyState
          title="Không tìm thấy chuyến tàu"
          description="Chuyến tàu này có thể đã hết chỗ hoặc đường dẫn không hợp lệ. Vui lòng tìm kiếm lại."
          action={<Button small kind="secondary" title="Quay lại kết quả" onPress={() => router.back()} />}
        />
      </View>
    );
  if (!trip)
    return (
      <View style={{ flex: 1 }}>
        <AppBar title="Chọn chỗ" />
        {tripError ? (
          <View style={{ padding: 16 }}>
            <Banner message={tripError} />
          </View>
        ) : (
          <Loading label="Đang tải thông tin chuyến tàu…" />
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
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Text v="smallStrong" color={colors.text2}>
          Hạng ghế
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {trip.seatClasses.map((sc) => {
            const on = String(sc.ticketItemId) === classId;
            const out = sc.stockAvailable <= 0;
            return (
              <Pressable
                key={String(sc.ticketItemId)}
                disabled={out}
                onPress={() => selectClass(String(sc.ticketItemId))}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: out }}
                style={{
                  minWidth: 112,
                  padding: 10,
                  gap: 2,
                  borderRadius: radius.md,
                  backgroundColor: on ? colors.navyLight : colors.surface,
                  borderWidth: on ? 1.5 : 1,
                  borderColor: on ? colors.navy : colors.border,
                  opacity: out ? 0.5 : 1,
                }}
              >
                <Text v="smallStrong">{sc.seatClass}</Text>
                <Row gap={4}>
                  <Text v="bodyStrong" color={isFlash(sc) ? colors.vermilion : colors.navy}>
                    {formatVndShort(effectivePrice(sc))}
                  </Text>
                  {isFlash(sc) ? <Ionicons name="flash" size={12} color={colors.vermilion} /> : null}
                </Row>
                <Text v="caption" color={out ? colors.text3 : sc.stockAvailable <= 10 ? colors.danger : colors.text3}>
                  {out ? "Hết chỗ" : `Còn ${sc.stockAvailable} chỗ`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {seatClass ? (
          <Card>
            <Row>
              <View style={{ flex: 1 }}>
                <Text v="bodyStrong">Số lượng hành khách</Text>
                <Text v="caption" color={colors.text3}>
                  Tối đa {maxQty} vé cho hạng {seatClass.seatClass}
                </Text>
              </View>
              <Stepper value={quantity} max={maxQty} onChange={setQuantity} />
            </Row>
          </Card>
        ) : null}

        <Segmented<Mode>
          value={autoAssign && mode === "manual" ? "auto" : mode}
          onChange={(m) => {
            setMode(m);
            setHint(null);
          }}
          options={[
            { value: "manual", label: "Chọn trên sơ đồ" },
            { value: "auto", label: "Hệ thống tự chọn" },
          ]}
        />

        {hint || lostHint ? <Banner kind="warning" message={(hint ?? lostHint) as string} /> : null}

        <Card>
          <Row>
            <Text v="smallStrong" style={{ flex: 1 }}>
              {seatClass?.seatClass ?? "Sơ đồ ghế"}
            </Text>
            {seats ? (
              <Text v="captionStrong" color={freeCount ? colors.success : colors.danger}>
                Còn {freeCount}/{seats.length} ghế trống
              </Text>
            ) : null}
            <Pressable onPress={() => setReload((k) => k + 1)} hitSlop={10} accessibilityLabel="Làm mới sơ đồ ghế">
              <Ionicons name="refresh" size={18} color={colors.navy} />
            </Pressable>
          </Row>
          {seatsLoading && !seats ? (
            <Loading label="Đang tải sơ đồ ghế…" />
          ) : seatsError ? (
            <Banner kind="warning" message={`Chưa tải được sơ đồ ghế (${seatsError}). Hệ thống sẽ tự xếp chỗ cho bạn.`} />
          ) : noMap ? (
            <Banner kind="info" message={`Hạng vé này chưa có sơ đồ ghế chi tiết. Hệ thống sẽ tự động xếp ${quantity} chỗ còn trống cho bạn.`} />
          ) : mode === "auto" ? (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
              <Ionicons name="sparkles-outline" size={28} color={colors.navy} />
              <Text v="bodyStrong">Hệ thống sẽ tự chọn chỗ</Text>
              <Text v="small" color={colors.text2} style={{ textAlign: "center" }}>
                {quantity} ghế trống phù hợp nhất sẽ được gán khi tạo đơn.
              </Text>
              <Button small kind="secondary" title="Chuyển sang tự chọn ghế" onPress={() => setMode("manual")} />
            </View>
          ) : seats ? (
            <>
              <SeatLegend />
              {freeCount < quantity ? (
                <Banner message={`Chỉ còn ${freeCount} ghế trống trên sơ đồ (bạn đang chọn ${quantity} hành khách). Hãy giảm số lượng hoặc để hệ thống tự chọn.`} />
              ) : null}
              <SeatMap seats={seats} selected={selected} onToggle={toggleSeat} />
            </>
          ) : null}
        </Card>
      </ScrollView>

      <BottomBar>
        <Row>
          <View style={{ flex: 1 }}>
            <Text v="captionStrong" color={ready ? colors.success : colors.text3}>
              {autoAssign ? `${quantity} vé · Tự động xếp chỗ` : `Đã chọn ${selected.length}/${quantity}${selected.length ? ` · Ghế ${selected.join(", ")}` : ""}`}
            </Text>
            <Text v="price" color={colors.vermilion}>
              {formatVnd(total)}
            </Text>
          </View>
          <Text v="caption" color={colors.text3}>
            {formatVnd(price)} × {quantity}
          </Text>
        </Row>
        <Button title="Tiếp tục" onPress={next} disabled={!seatClass || seatClass.stockAvailable <= 0} />
      </BottomBar>
    </View>
  );
}
