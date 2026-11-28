"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Minus,
  Package,
  Plus,
  Receipt,
  Send,
  ShieldCheck,
  Ticket as TicketIcon,
  Users,
  Zap,
} from "lucide-react";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type {
  DeliveryMethod,
  PassengerInput,
  PlaceOrderRequest,
  PlaceOrderResponse,
  PaymentMethod,
  TicketDetail,
} from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { BookingStepper } from "@/components/BookingStepper";
import {
  AssignedSeatBadge,
  SeatMap,
  SeatSummaryRow,
  SeatValidationAlert,
  useSeatSelection,
} from "@/components/SeatMap";
import {
  DeliveryMethodSelector,
  PaymentMethodSelector,
} from "@/components/PaymentDeliverySelector";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

function emptyPassenger(): PassengerInput {
  return {
    passengerName: "",
    passengerId: "",
    departureStation: "",
    arrivalStation: "",
    departureTime: "",
    seatClass: "",
    seatNumber: "",
  };
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VNPAY");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("E_TICKET");
  const [recipientName, setRecipientName] = useState("");
  const [recipientContact, setRecipientContact] = useState("");
  const [terminalId, setTerminalId] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [passengers, setPassengers] = useState<PassengerInput[]>([emptyPassenger()]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef<string>(generateUuid());

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`/login?returnTo=${encodeURIComponent(`/tickets/${id}`)}`);
    }
  }, [authLoading, isAuthenticated, id, router]);

  useEffect(() => {
    let cancelled = false;
    apiGet<TicketDetail>(`/tickets/${id}`)
      .then((data) => {
        if (!cancelled) setTicket(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resize passenger list to match quantity
    setPassengers((prev) => {
      const next = [...prev];
      if (quantity > next.length) {
        while (next.length < quantity) next.push(emptyPassenger());
      } else if (quantity < next.length) {
        next.length = quantity;
      }
      return next;
    });
  }, [quantity]);

  const updatePassenger = (index: number, field: keyof PassengerInput, value: string) => {
    setPassengers((prev) =>
      prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)),
    );
  };

  const maxQuantity = ticket ? Math.max(1, ticket.stockAvailable) : 1;

  const seatSelection = useSeatSelection(ticket?.id ?? null, quantity);

  const effectivePrice = useMemo(() => {
    if (!ticket) return 0;
    return ticket.priceFlash > 0 ? ticket.priceFlash : ticket.priceOriginal;
  }, [ticket]);

  const adjustQuantity = (delta: number) => {
    const nextQuantity = Math.min(maxQuantity, Math.max(1, quantity + delta));
    seatSelection.clampToQuantity(nextQuantity);
    setQuantity(nextQuantity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    if (!seatSelection.isSeatsReady) {
      setSubmitError(
        seatSelection.seatValidationMessage ||
          "Vui lòng chọn đủ số ghế hoặc bật chế độ để hệ thống tự chọn chỗ.",
      );
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      const body: PlaceOrderRequest = {
        ticketItemId: ticket.id,
        quantity,
        idempotencyKey: idempotencyKeyRef.current,
        paymentMethod,
        deliveryMethod,
        recipientName,
        recipientContact,
        terminalId: terminalId || undefined,
        orderNotes: orderNotes || undefined,
        passengers: passengers.map((p, idx) => ({
          passengerName: p.passengerName,
          passengerId: p.passengerId,
          departureStation: p.departureStation,
          arrivalStation: p.arrivalStation,
          departureTime: p.departureTime,
          seatClass: p.seatClass,
          ...(seatSelection.effectiveAutoAssign
            ? {}
            : { seatNumber: seatSelection.selectedSeats[idx] }),
        })),
      };
      const res = await apiPost<PlaceOrderResponse>("/orders", body);
      if (!res.accepted) {
        idempotencyKeyRef.current = generateUuid();
        seatSelection.refreshSeats();
        setSubmitError(res.message || res.failureCode || "Đơn đặt vé chưa được chấp nhận");
        return;
      }
      router.push(`/checkout/${res.orderNumber}`);
    } catch (err) {
      idempotencyKeyRef.current = generateUuid();
      seatSelection.refreshSeats();
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || (!isAuthenticated && !authLoading)) {
    return <Spinner label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={loadError} />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SkeletonCard />
        </div>
        <div className="lg:col-span-5">
          <SkeletonCard />
        </div>
      </div>
    );
  }

  const isFlash = ticket.priceFlash > 0 && ticket.priceFlash !== ticket.priceOriginal;
  const stockRatio =
    ticket.stockInitial > 0
      ? Math.max(0, Math.min(1, ticket.stockAvailable / ticket.stockInitial))
      : 0;
  const flashSavings = isFlash ? (ticket.priceOriginal - ticket.priceFlash) * quantity : 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách vé mở bán
        </Link>
        <span className="font-mono text-xs text-muted-foreground">Mã vé #{ticket.id}</span>
      </div>

      <BookingStepper currentStep={2} />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main form column */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card>
            <CardHeader className="bg-surface-muted/70">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-xl">{ticket.name}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{ticket.description}</p>
                </div>
                <Badge variant={ticket.status !== 0 ? "success" : "neutral"}>
                  {ticket.status !== 0 ? "Đang mở bán" : "Tạm ngưng"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {isFlash && (
                    <Badge variant="accent" className="mb-1.5">
                      <Zap className="h-3 w-3" />
                      Giá Flash Sale
                    </Badge>
                  )}
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-2xl font-bold tabular-nums text-accent-hover">
                      {formatVnd(effectivePrice)}
                    </span>
                    {isFlash && (
                      <span className="text-sm text-muted-foreground line-through">
                        {formatVnd(ticket.priceOriginal)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-border-strong bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => adjustQuantity(-1)}
                    disabled={quantity <= 1}
                    aria-label="Giảm số lượng"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-8 text-center font-mono text-sm font-bold text-foreground">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustQuantity(1)}
                    disabled={quantity >= maxQuantity}
                    aria-label="Tăng số lượng"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Package className="h-3.5 w-3.5" /> Tồn kho còn lại
                  </span>
                  <span className="font-semibold text-foreground">
                    {ticket.stockAvailable} / {ticket.stockInitial}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{ width: `${stockRatio * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Thời gian mở bán: {formatDate(ticket.saleStartTime)} &rarr;{" "}
                  {formatDate(ticket.saleEndTime)}
                </span>
              </div>
            </CardContent>
          </Card>

          {ticket.stockAvailable > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Chọn chỗ ngồi</CardTitle>
              </CardHeader>
              <CardContent>
                <SeatMap
                  seats={seatSelection.seats}
                  loading={seatSelection.loading}
                  error={seatSelection.error}
                  quantity={quantity}
                  selectedSeats={seatSelection.selectedSeats}
                  autoAssign={seatSelection.autoAssign}
                  takenNotice={seatSelection.takenNotice}
                  onToggleSeat={seatSelection.toggleSeat}
                  onClearSeats={seatSelection.clearSeats}
                  onAutoAssignChange={seatSelection.setAutoAssign}
                  onRefresh={seatSelection.refreshSeats}
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                Thông tin người nhận &amp; ghi chú
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="recipientName">Tên người nhận</Label>
                <Input
                  id="recipientName"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="VD: Nguyễn Văn An"
                />
              </div>
              <div>
                <Label htmlFor="recipientContact">Liên hệ</Label>
                <Input
                  id="recipientContact"
                  required
                  value={recipientContact}
                  onChange={(e) => setRecipientContact(e.target.value)}
                  placeholder="Số điện thoại hoặc email"
                />
              </div>
              <div>
                <Label htmlFor="terminalId">
                  Terminal ID <span className="font-normal text-muted-foreground">(tùy chọn)</span>
                </Label>
                <Input
                  id="terminalId"
                  value={terminalId}
                  onChange={(e) => setTerminalId(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="orderNotes">
                  Ghi chú đơn hàng{" "}
                  <span className="font-normal text-muted-foreground">(tùy chọn)</span>
                </Label>
                <Input
                  id="orderNotes"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Thông tin hành khách ({passengers.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {passengers.map((p, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-muted p-4 sm:grid-cols-3"
                >
                  <div className="col-span-1 text-xs font-bold uppercase tracking-wide text-primary sm:col-span-3">
                    Hành khách {idx + 1}
                  </div>
                  <Input
                    required
                    placeholder="Họ và tên"
                    value={p.passengerName}
                    onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Số CMND/CCCD"
                    value={p.passengerId}
                    onChange={(e) => updatePassenger(idx, "passengerId", e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Hạng ghế"
                    value={p.seatClass}
                    onChange={(e) => updatePassenger(idx, "seatClass", e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Ga đi"
                    value={p.departureStation}
                    onChange={(e) => updatePassenger(idx, "departureStation", e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Ga đến"
                    value={p.arrivalStation}
                    onChange={(e) => updatePassenger(idx, "arrivalStation", e.target.value)}
                  />
                  <div
                    aria-label={`Số ghế hành khách ${idx + 1}`}
                    className="flex h-10 items-center justify-between rounded-lg border border-border bg-surface px-3 text-xs"
                  >
                    <span className="text-muted-foreground">Số ghế</span>
                    <AssignedSeatBadge
                      seatNumber={seatSelection.selectedSeats[idx]}
                      autoAssign={seatSelection.effectiveAutoAssign}
                      emptyLabel="Chưa chọn"
                      autoLabel="Tự động"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-3">
                    <Label className="mb-1 text-xs text-muted-foreground">Giờ khởi hành</Label>
                    <Input
                      required
                      type="datetime-local"
                      value={p.departureTime}
                      onChange={(e) => updatePassenger(idx, "departureTime", e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Thanh toán &amp; nhận vé</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div>
                <Label className="mb-2">Phương thức thanh toán</Label>
                <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
              </div>
              <div>
                <Label className="mb-2">Hình thức nhận vé</Label>
                <DeliveryMethodSelector value={deliveryMethod} onChange={setDeliveryMethod} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sticky Order Summary Sidebar */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-24 border-primary/20">
            <CardHeader className="rounded-t-xl bg-navy text-white">
              <CardTitle className="flex items-center gap-2 text-white">
                <TicketIcon className="h-4 w-4 text-accent" />
                Tóm tắt đơn vé
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <ErrorBanner message={submitError} />

              <dl className="flex flex-col gap-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Sản phẩm</dt>
                  <dd className="text-right font-semibold text-foreground">{ticket.name}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">Đơn giá</dt>
                  <dd className="font-mono font-semibold text-foreground">
                    {formatVnd(effectivePrice)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">Số lượng</dt>
                  <dd className="font-semibold text-foreground">&times; {quantity}</dd>
                </div>
                <SeatSummaryRow
                  effectiveAutoAssign={seatSelection.effectiveAutoAssign}
                  selectedSeats={seatSelection.selectedSeats}
                />
                {flashSavings > 0 && (
                  <div className="flex items-center justify-between text-success">
                    <dt>Tiết kiệm Flash Sale</dt>
                    <dd className="font-mono font-semibold">-{formatVnd(flashSavings)}</dd>
                  </div>
                )}
              </dl>

              <div className="flex items-baseline justify-between border-t border-border pt-4">
                <span className="text-sm font-bold text-foreground">Tổng thanh toán</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-accent-hover">
                  {formatVnd(effectivePrice * quantity)}
                </span>
              </div>

              {ticket.stockAvailable > 0 && (
                <SeatValidationAlert seatSelection={seatSelection} />
              )}

              <Button
                type="submit"
                variant="accent"
                disabled={submitting || ticket.stockAvailable <= 0 || !seatSelection.isSeatsReady}
                loading={submitting}
                size="lg"
                className="w-full"
              >
                {!submitting && <Send className="h-4 w-4" />}
                {ticket.stockAvailable <= 0
                  ? "Đã hết vé"
                  : submitting
                    ? "Đang đặt vé..."
                    : "Đặt vé & Tiếp tục thanh toán"}
              </Button>

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-success" />
                <span>Chuyển hướng tự động tới trang thanh toán an toàn</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
