import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { useBooking } from "@/context/booking";
import { api, errorMessage } from "@/lib/api";
import { fareOf, PASSENGER_TYPES, totalOf } from "@/lib/fares";
import { comparePrice, effectivePrice, formatDateTime, formatVnd, promotionApplies, seatClassName } from "@/lib/format";
import { t as translate } from "@/lib/i18n";
import { loadSavedPassengers, removeSavedPassenger, savePassengers, type SavedPassenger } from "@/lib/saved-passengers";
import { colors, radius } from "@/lib/theme";
import type { DeliveryMethod, OrderDetail, PassengerType, PlaceOrderRequest, PlaceOrderResponse } from "@/lib/types";
import { OrderKey } from "@/lib/order-key";
import { AppBar, Badge, Banner, BookingStepper, BottomBar, Button, Card, Chip, Divider, Field, Line, Loading, Row, Segmented, Text } from "@/components/ui";

interface PassengerForm {
  name: string;
  idNumber: string;
  type: PassengerType;
}

const PHONE_RE = /^(\+?84|0)\d{9,10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function idError(v: string): string | null {
  const s = v.trim();
  if (!s) return translate("pax.idRequired");
  if (/^\d+$/.test(s)) return s.length === 9 || s.length === 12 ? null : translate("pax.idLength");
  return /^[A-Za-z0-9]{6,12}$/.test(s) ? null : translate("pax.passportInvalid");
}

function nameError(v: string): string | null {
  const s = v.trim();
  if (!s) return translate("pax.nameRequired");
  return s.split(/\s+/).length < 2 ? translate("pax.nameFull") : null;
}

export default function PassengersScreen() {
  const { t } = useI18n();
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { status, user } = useAuth();
  const { draft, recipient, setRecipient, requestSeatRefresh } = useBooking();
  const wayBack = draft?.pairedWith;
  const [recipientName, setRecipientName] = useState((wayBack && recipient?.name) || "");
  const [recipientContact, setRecipientContact] = useState((wayBack && recipient?.contact) || (user?.email ?? ""));
  const [delivery, setDelivery] = useState<DeliveryMethod>("E_TICKET");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<PassengerForm[]>([]);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seatConflict, setSeatConflict] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [orderKey] = useState(() => new OrderKey());
  const [saved, setSaved] = useState<SavedPassenger[]>([]);
  const [remember, setRemember] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (userId === undefined) return;
    let cancelled = false;
    loadSavedPassengers(userId).then((list) => !cancelled && setSaved(list));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // The same people travel back; nothing typed yet is overwritten.
  useEffect(() => {
    if (!wayBack || userId === undefined) return;
    let cancelled = false;
    api
      .get<OrderDetail>(`/orders/${encodeURIComponent(wayBack)}`)
      .then((o) => {
        if (cancelled) return;
        const people = o.passengers.map((p) => ({ name: p.passengerName, idNumber: p.passengerId, type: p.passengerType ?? "ADULT" }));
        setRows((typed) => (typed.length ? typed : people));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wayBack, userId]);

  // One form row per ticket in the draft (rows beyond what was typed start empty).
  const passengers: PassengerForm[] = Array.from({ length: draft?.quantity ?? 1 }, (_, i) => rows[i] ?? { name: "", idNumber: "", type: "ADULT" });

  if (status === "loading") return <Loading />;
  if (status === "guest") return <Redirect href={{ pathname: "/login", params: { returnTo: `/trips/${tripId}/passengers` } }} />;
  if (!draft || String(draft.trip.tripId) !== String(tripId)) return <Redirect href={{ pathname: "/trips/[tripId]", params: { tripId } }} />;

  const { trip, seatClass, quantity, seats, autoAssign } = draft;
  const price = effectivePrice(seatClass, quantity);
  const total = totalOf(seatClass, passengers.map((p) => p.type));
  const concessions = price * quantity - total;
  const compare = comparePrice(seatClass, quantity);
  const savings = compare ? (compare - price) * quantity : 0;

  const contact = recipientContact.trim();
  const errors = {
    recipientName: nameError(recipientName),
    recipientContact: !contact
      ? t("pax.contactRequired")
      : PHONE_RE.test(contact.replace(/[\s.]/g, "")) || EMAIL_RE.test(contact)
        ? null
        : t("pax.contactInvalid"),
    passengers: passengers.map((p) => ({ name: nameError(p.name), id: idError(p.idNumber) })),
  };
  const ids = passengers.map((p) => p.idNumber.trim()).filter(Boolean);
  const duplicateId = new Set(ids).size !== ids.length;
  const valid =
    !errors.recipientName && !errors.recipientContact && !duplicateId && errors.passengers.every((e) => !e.name && !e.id);

  const update = (i: number, patch: Partial<PassengerForm>) =>
    setRows(passengers.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  // A saved person goes into the first empty row, so tapping two names fills two passengers.
  const freeRow = passengers.findIndex((p) => !p.name.trim() && !p.idNumber.trim());
  const unusedSaved = saved.filter((s) => !passengers.some((p) => p.idNumber.trim() === s.idNumber));

  const submit = async () => {
    setTouched(true);
    if (!valid) {
      setError(duplicateId ? t("pax.duplicate") : t("pax.check"));
      return;
    }
    setError(null);
    setSeatConflict(false);
    setSubmitting(true);
    try {
      const order: Omit<PlaceOrderRequest, "idempotencyKey"> = {
        ticketItemId: Number(seatClass.ticketItemId),
        quantity,
        expectedTotal: total,
        pairedWith: wayBack,
        paymentMethod: "VNPAY", // final method is chosen on the payment screen (POST /orders/:n/pay)
        deliveryMethod: delivery,
        recipientName: recipientName.trim(),
        recipientContact: contact,
        orderNotes: notes.trim() || undefined,
        passengers: passengers.map((p, i) => ({
          passengerName: p.name.trim(),
          passengerId: p.idNumber.trim(),
          passengerType: p.type,
          ...(autoAssign ? {} : { seatNumber: seats[i] }),
        })),
      };
      const body: PlaceOrderRequest = { ...order, idempotencyKey: orderKey.keyFor(order) };
      const res = await api.post<PlaceOrderResponse>("/orders", body);
      if (!res.accepted) orderKey.rejected(res.failureCode);
      if (res.failureCode === "PRICE_CHANGED") {
        setError(res.message);
        setSeatConflict(true); // offers the way back to the seat screen, which loads the new price
        requestSeatRefresh();
        return;
      }
      if (!res.accepted) throw new Error(res.message || res.failureCode || t("pax.rejected"));
      setRecipient({ name: recipientName.trim(), contact });
      // The order is placed: failing to remember names must not look like a failed booking.
      if (remember && userId !== undefined)
        await savePassengers(userId, passengers.map((p) => ({ name: p.name.trim(), idNumber: p.idNumber.trim() }))).catch(() => undefined);
      router.replace({ pathname: "/checkout/[orderNumber]", params: { orderNumber: res.orderNumber } });
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      if (!autoAssign && /seat|ghế|chỗ/i.test(msg)) {
        setSeatConflict(true);
        requestSeatRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <AppBar
        title={t("pax.title")}
        subtitle={`${trip.trainName} · ${seatClassName(seatClass.seatClass)} · ${autoAssign ? t("common.autoSeat") : t("common.seat", { seats: seats.join(", ") })}`}
      />
      <BookingStepper active={2} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Banner kind="warning" message={t("pax.warning")} />
        {error ? <Banner message={error} /> : null}
        {seatConflict ? (
          <Button kind="secondary" small icon="grid-outline" title={t("pax.repick")} onPress={() => router.back()} />
        ) : null}

        <Card>
          <SectionTitle n={1} title={t("pax.recipient")} />
          <Field label={t("pax.recipientName")} icon="person-outline" value={recipientName} onChangeText={setRecipientName} placeholder={t("pax.recipientEx")} autoCapitalize="words" error={touched ? errors.recipientName : null} />
          <Field label={t("pax.contact")} icon="call-outline" value={recipientContact} onChangeText={setRecipientContact} placeholder={t("pax.contactEx")} autoCapitalize="none" keyboardType="email-address" error={touched ? errors.recipientContact : null} />
        </Card>

        <Card>
          <SectionTitle n={2} title={t("pax.list", { n: quantity })} />
          {unusedSaved.length ? (
            <View style={{ gap: 8 }}>
              <Text v="captionStrong" color={colors.text2}>
                {t("pax.saved")}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {unusedSaved.map((s) => (
                  <View key={s.idNumber} style={{ flexDirection: "row", borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm }}>
                    <Pressable
                      disabled={freeRow < 0}
                      onPress={() => update(freeRow, { name: s.name, idNumber: s.idNumber })}
                      accessibilityRole="button"
                      accessibilityLabel={t("pax.savedUse", { name: s.name })}
                      style={{ paddingLeft: 12, paddingVertical: 11, opacity: freeRow < 0 ? 0.5 : 1 }}
                    >
                      <Text v="smallStrong" color={colors.navy}>
                        {s.name}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => userId !== undefined && void removeSavedPassenger(userId, s.idNumber).then(setSaved)}
                      accessibilityRole="button"
                      accessibilityLabel={t("pax.savedRemove", { name: s.name })}
                      style={{ width: 40, alignItems: "center", justifyContent: "center" }}
                    >
                      <Ionicons name="close" size={16} color={colors.text2} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {passengers.map((p, i) => (
            <View key={i} style={{ gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg }}>
              <Row>
                <Text v="smallStrong" style={{ flex: 1 }}>
                  {t("common.passengerNo", { n: i + 1 })}
                </Text>
                {i === 0 && recipientName.trim() && !p.name ? (
                  <Pressable onPress={() => update(0, { name: recipientName.trim() })}>
                    <Text v="captionStrong" color={colors.navy}>
                      {t("pax.same")}
                    </Text>
                  </Pressable>
                ) : null}
                <Badge label={autoAssign ? t("common.autoSeat") : t("common.seat", { seats: seats[i] })} bg={colors.navy} fg="#fff" />
              </Row>
              <Field label={t("pax.name")} value={p.name} onChangeText={(name) => update(i, { name })} placeholder={t("pax.nameEx")} autoCapitalize="words" error={touched ? errors.passengers[i]?.name : null} />
              <Field label={t("pax.id")} icon="card-outline" value={p.idNumber} onChangeText={(idNumber) => update(i, { idNumber })} placeholder={t("pax.idEx")} autoCapitalize="characters" error={touched ? errors.passengers[i]?.id : null} />
              <View style={{ gap: 6 }}>
                <Text v="captionStrong" color={colors.text2}>
                  {t("type.label")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {PASSENGER_TYPES.map((type) => (
                    <Chip key={type} label={t(`type.${type}`)} active={p.type === type} onPress={() => update(i, { type })} />
                  ))}
                </View>
                <Text v="small" color={colors.text2}>
                  {formatVnd(fareOf(seatClass, p.type, quantity))}
                </Text>
              </View>
            </View>
          ))}
          <Text v="caption" color={colors.text2}>
            {t("type.hint")}
          </Text>
          <Pressable
            onPress={() => setRemember((r) => !r)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: remember }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
          >
            <Ionicons name={remember ? "checkbox" : "square-outline"} size={22} color={colors.navy} />
            <Text v="small" style={{ flex: 1 }}>
              {t("pax.remember")}
            </Text>
          </Pressable>
        </Card>

        <Card>
          <SectionTitle n={3} title={t("pax.delivery")} />
          <Segmented<DeliveryMethod>
            value={delivery}
            onChange={setDelivery}
            options={[
              { value: "E_TICKET", label: t("pax.eticket") },
              { value: "POSTAL", label: t("pax.postal") },
            ]}
          />
          <Field label={t("pax.notes")} value={notes} onChangeText={setNotes} placeholder={t("pax.notesEx")} multiline style={{ minHeight: 22 }} />
        </Card>

        {showDetail ? (
          <Card>
            <Text v="bodyStrong">{t("pax.summary")}</Text>
            <Line k={t("pax.train")} v={`${trip.trainName} · ${trip.originName} → ${trip.destinationName}`} />
            <Line k={t("pax.departure")} v={formatDateTime(trip.departureTime)} />
            <Line k={t("common.seatClass")} v={seatClassName(seatClass.seatClass)} />
            <Line k={t("pax.unitPrice")} v={formatVnd(price)} />
            <Line k={t("pax.quantity")} v={`× ${t("common.tickets", { n: quantity })}`} />
            {savings ? <Line k={t(promotionApplies(seatClass, quantity) ? "pax.promotionSaving" : "pax.saving")} v={`−${formatVnd(savings)}`} color={colors.success} /> : null}
            {concessions > 0 ? <Line k={t("pax.concession")} v={`−${formatVnd(concessions)}`} color={colors.success} /> : null}
            <Divider />
            <Line k={t("common.total")} v={formatVnd(total)} color={colors.vermilion} strong />
          </Card>
        ) : null}
      </ScrollView>
      <BottomBar>
        <Row>
          <View style={{ flex: 1 }}>
            <Text v="caption" color={colors.text3}>
              {t("common.total")}
            </Text>
            <Text v="price" color={colors.vermilion}>
              {formatVnd(total)}
            </Text>
          </View>
          <Pressable onPress={() => setShowDetail((s) => !s)} hitSlop={10}>
            <Row gap={4}>
              <Text v="smallStrong" color={colors.navy}>
                {t("pax.detail")}
              </Text>
              <Ionicons name={showDetail ? "chevron-up" : "chevron-down"} size={16} color={colors.navy} />
            </Row>
          </Pressable>
        </Row>
        <Button title={t("pax.submit")} onPress={submit} loading={submitting} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

function SectionTitle({ n, title }: { n: number; title: string }) {
  return (
    <Row gap={8}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}>
        <Text v="captionStrong" color="#fff">
          {n}
        </Text>
      </View>
      <Text v="bodyStrong">{title}</Text>
    </Row>
  );
}
