import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { useBooking } from "@/context/booking";
import { api, errorMessage } from "@/lib/api";
import { effectivePrice, formatDateTime, formatVnd, isFlash } from "@/lib/format";
import { colors, radius } from "@/lib/theme";
import type { DeliveryMethod, PlaceOrderRequest, PlaceOrderResponse } from "@/lib/types";
import { uuid } from "@/lib/uuid";
import { AppBar, Badge, Banner, BookingStepper, BottomBar, Button, Card, Divider, Field, Line, Loading, Row, Segmented, Text } from "@/components/ui";

interface PassengerForm {
  name: string;
  idNumber: string;
}

const PHONE_RE = /^(\+?84|0)\d{9,10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function idError(v: string): string | null {
  const s = v.trim();
  if (!s) return "Vui lòng nhập số giấy tờ";
  if (/^\d+$/.test(s)) return s.length === 9 || s.length === 12 ? null : "CMND gồm 9 số, CCCD gồm 12 số";
  return /^[A-Za-z0-9]{6,12}$/.test(s) ? null : "Số hộ chiếu không hợp lệ";
}

function nameError(v: string): string | null {
  const s = v.trim();
  if (!s) return "Vui lòng nhập họ tên";
  return s.split(/\s+/).length < 2 ? "Nhập đầy đủ họ và tên" : null;
}

export default function PassengersScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { status, user } = useAuth();
  const { draft, requestSeatRefresh } = useBooking();
  const [recipientName, setRecipientName] = useState("");
  const [recipientContact, setRecipientContact] = useState(user?.email ?? "");
  const [delivery, setDelivery] = useState<DeliveryMethod>("E_TICKET");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<PassengerForm[]>([]);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seatConflict, setSeatConflict] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const keyRef = useRef("");

  // One form row per ticket in the draft (rows beyond what was typed start empty).
  const passengers: PassengerForm[] = Array.from({ length: draft?.quantity ?? 1 }, (_, i) => rows[i] ?? { name: "", idNumber: "" });

  if (status === "loading") return <Loading />;
  if (status === "guest") return <Redirect href={{ pathname: "/login", params: { returnTo: `/trips/${tripId}/passengers` } }} />;
  if (!draft || String(draft.trip.tripId) !== String(tripId)) return <Redirect href={{ pathname: "/trips/[tripId]", params: { tripId } }} />;

  const { trip, seatClass, quantity, seats, autoAssign } = draft;
  const price = effectivePrice(seatClass);
  const total = price * quantity;
  const savings = isFlash(seatClass) ? (seatClass.priceOriginal - seatClass.priceFlash) * quantity : 0;

  const contact = recipientContact.trim();
  const errors = {
    recipientName: nameError(recipientName),
    recipientContact: !contact
      ? "Vui lòng nhập số điện thoại hoặc email"
      : PHONE_RE.test(contact.replace(/[\s.]/g, "")) || EMAIL_RE.test(contact)
        ? null
        : "Số điện thoại hoặc email không hợp lệ",
    passengers: passengers.map((p) => ({ name: nameError(p.name), id: idError(p.idNumber) })),
  };
  const ids = passengers.map((p) => p.idNumber.trim()).filter(Boolean);
  const duplicateId = new Set(ids).size !== ids.length;
  const valid =
    !errors.recipientName && !errors.recipientContact && !duplicateId && errors.passengers.every((e) => !e.name && !e.id);

  const update = (i: number, patch: Partial<PassengerForm>) =>
    setRows(passengers.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const submit = async () => {
    setTouched(true);
    if (!valid) {
      setError(duplicateId ? "Mỗi hành khách phải có số giấy tờ khác nhau" : "Vui lòng kiểm tra lại các thông tin còn thiếu");
      return;
    }
    if (!keyRef.current) keyRef.current = uuid();
    setError(null);
    setSeatConflict(false);
    setSubmitting(true);
    try {
      const body: PlaceOrderRequest = {
        ticketItemId: Number(seatClass.ticketItemId),
        quantity,
        idempotencyKey: keyRef.current,
        paymentMethod: "VNPAY", // final method is chosen on the payment screen (POST /orders/:n/pay)
        deliveryMethod: delivery,
        recipientName: recipientName.trim(),
        recipientContact: contact,
        orderNotes: notes.trim() || undefined,
        passengers: passengers.map((p, i) => ({
          passengerName: p.name.trim(),
          passengerId: p.idNumber.trim(),
          ...(autoAssign ? {} : { seatNumber: seats[i] }),
        })),
      };
      const res = await api.post<PlaceOrderResponse>("/orders", body);
      if (!res.accepted) throw new Error(res.message || res.failureCode || "Đơn đặt vé chưa được chấp nhận");
      router.replace({ pathname: "/checkout/[orderNumber]", params: { orderNumber: res.orderNumber } });
    } catch (e) {
      // A rejected attempt is a new order next time: never reuse its idempotency key.
      keyRef.current = uuid();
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
        title="Thông tin đặt vé"
        subtitle={`${trip.trainName} · ${seatClass.seatClass}${autoAssign ? " · Tự xếp chỗ" : ` · Ghế ${seats.join(", ")}`}`}
      />
      <BookingStepper active={1} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Banner kind="warning" message="Họ tên & số giấy tờ phải đúng CCCD/Hộ chiếu. Vé Tết không đổi tên sau khi xuất." />
        {error ? <Banner message={error} /> : null}
        {seatConflict ? (
          <Button kind="secondary" small icon="grid-outline" title="Chọn lại ghế" onPress={() => router.back()} />
        ) : null}

        <Card>
          <SectionTitle n={1} title="Người nhận vé" />
          <Field label="Họ và tên người nhận" icon="person-outline" value={recipientName} onChangeText={setRecipientName} placeholder="VD: Nguyễn Văn An" autoCapitalize="words" error={touched ? errors.recipientName : null} />
          <Field label="Số điện thoại hoặc Email" icon="call-outline" value={recipientContact} onChangeText={setRecipientContact} placeholder="VD: 0901234567 hoặc email" autoCapitalize="none" keyboardType="email-address" error={touched ? errors.recipientContact : null} />
        </Card>

        <Card>
          <SectionTitle n={2} title={`Hành khách (${quantity})`} />
          {passengers.map((p, i) => (
            <View key={i} style={{ gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg }}>
              <Row>
                <Text v="smallStrong" style={{ flex: 1 }}>
                  Hành khách {i + 1}
                </Text>
                {i === 0 && recipientName.trim() && !p.name ? (
                  <Pressable onPress={() => update(0, { name: recipientName.trim() })}>
                    <Text v="captionStrong" color={colors.navy}>
                      Là người nhận vé
                    </Text>
                  </Pressable>
                ) : null}
                <Badge label={autoAssign ? "Tự xếp chỗ" : `Ghế ${seats[i]}`} bg={colors.navy} fg="#fff" />
              </Row>
              <Field label="Họ và tên trên vé" value={p.name} onChangeText={(name) => update(i, { name })} placeholder="Nhập đúng theo CCCD/CMND" autoCapitalize="words" error={touched ? errors.passengers[i]?.name : null} />
              <Field label="Số CMND / CCCD / Hộ chiếu" icon="card-outline" value={p.idNumber} onChangeText={(idNumber) => update(i, { idNumber })} placeholder="VD: 079099001234" autoCapitalize="characters" error={touched ? errors.passengers[i]?.id : null} />
            </View>
          ))}
        </Card>

        <Card>
          <SectionTitle n={3} title="Hình thức nhận vé" />
          <Segmented<DeliveryMethod>
            value={delivery}
            onChange={setDelivery}
            options={[
              { value: "E_TICKET", label: "Vé điện tử (QR)" },
              { value: "POSTAL", label: "Gửi qua bưu điện" },
            ]}
          />
          <Field label="Ghi chú (không bắt buộc)" value={notes} onChangeText={setNotes} placeholder="VD: Hành khách đi cùng trẻ nhỏ" multiline style={{ minHeight: 22 }} />
        </Card>

        {showDetail ? (
          <Card>
            <Text v="bodyStrong">Tóm tắt đặt vé</Text>
            <Line k="Tàu" v={`${trip.trainName} · ${trip.originName} → ${trip.destinationName}`} />
            <Line k="Khởi hành" v={formatDateTime(trip.departureTime)} />
            <Line k="Hạng ghế" v={seatClass.seatClass} />
            <Line k="Đơn giá" v={formatVnd(price)} />
            <Line k="Số lượng" v={`× ${quantity} vé`} />
            {savings ? <Line k="Tiết kiệm Flash Sale" v={`−${formatVnd(savings)}`} color={colors.success} /> : null}
            <Divider />
            <Line k="Tổng thanh toán" v={formatVnd(total)} color={colors.vermilion} strong />
          </Card>
        ) : null}
      </ScrollView>
      <BottomBar>
        <Row>
          <View style={{ flex: 1 }}>
            <Text v="caption" color={colors.text3}>
              Tổng thanh toán
            </Text>
            <Text v="price" color={colors.vermilion}>
              {formatVnd(total)}
            </Text>
          </View>
          <Pressable onPress={() => setShowDetail((s) => !s)} hitSlop={10}>
            <Row gap={4}>
              <Text v="smallStrong" color={colors.navy}>
                Chi tiết
              </Text>
              <Ionicons name={showDetail ? "chevron-up" : "chevron-down"} size={16} color={colors.navy} />
            </Row>
          </Pressable>
        </Row>
        <Button title="Giữ chỗ & thanh toán" onPress={submit} loading={submitting} />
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
