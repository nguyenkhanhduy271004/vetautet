"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Minus,
  Plus,
  Receipt,
  Send,
  ShieldCheck,
  TrainFront,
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
  SeatClassOption,
  TripSearchResponse,
  TripSearchResult,
} from "@/types/api";
import { formatDate, formatDuration, formatTime, formatVnd } from "@/lib/format";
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
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/context/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { cn } from "@/components/ui/cn";

function emptyPassenger(): PassengerInput {
  return { passengerName: "", passengerId: "" };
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

export default function TripDetailPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  return (
    <Suspense fallback={<Spinner label="Đang tải thông tin chuyến tàu..." />}>
      <TripDetailPageInner params={params} />
    </Suspense>
  );
}

function TripDetailPageInner({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const origin = searchParams.get("origin") ?? "";
  const destination = searchParams.get("destination") ?? "";
  const date = searchParams.get("date") ?? "";
  const initialTicketItemId = searchParams.get("ticketItemId");

  const [trip, setTrip] = useState<TripSearchResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [selectedTicketItemId, setSelectedTicketItemId] = useState<string | null>(
    initialTicketItemId,
  );
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VNPAY");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("E_TICKET");
  const [recipientName, setRecipientName] = useState("");
  const [recipientContact, setRecipientContact] = useState("");
  const [passengers, setPassengers] = useState<PassengerInput[]>([emptyPassenger()]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef<string>(generateUuid());
  const returnTo = `/trips/${tripId}?${searchParams.toString()}`;

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, returnTo]);

  useEffect(() => {
    if (!origin || !destination || !date) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- surface a missing-query error once on mount
      setLoadError("Thiếu thông tin ga đi / ga đến / ngày đi.");
      return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({ origin, destination, date, page: "1", limit: "100" });
    apiGet<TripSearchResponse>(`/trips/search?${qs.toString()}`)
      .then((data) => {
        if (cancelled) return;
        const match = (data.trips ?? []).find((t) => String(t.tripId) === String(tripId));
        if (!match) {
          setNotFound(true);
          return;
        }
        setTrip(match);
        setSelectedTicketItemId((prev) => {
          if (prev && match.seatClasses.some((sc) => String(sc.ticketItemId) === prev && sc.stockAvailable > 0)) {
            return prev;
          }
          const firstAvailable = match.seatClasses.find((sc) => sc.stockAvailable > 0);
          return firstAvailable ? String(firstAvailable.ticketItemId) : null;
        });
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [origin, destination, date, tripId]);

  const selectedSeatClass = useMemo<SeatClassOption | null>(() => {
    if (!trip || !selectedTicketItemId) return null;
    return trip.seatClasses.find((sc) => String(sc.ticketItemId) === selectedTicketItemId) ?? null;
  }, [trip, selectedTicketItemId]);

  const maxQuantity = selectedSeatClass ? Math.max(1, selectedSeatClass.stockAvailable) : 1;

  const seatSelection = useSeatSelection(selectedSeatClass?.ticketItemId ?? null, quantity);

  const effectivePrice = useMemo(() => {
    if (!selectedSeatClass) return 0;
    return selectedSeatClass.priceFlash > 0
      ? selectedSeatClass.priceFlash
      : selectedSeatClass.priceOriginal;
  }, [selectedSeatClass]);

  const flashSavings = useMemo(() => {
    if (!selectedSeatClass) return 0;
    if (
      selectedSeatClass.priceFlash > 0 &&
      selectedSeatClass.priceFlash < selectedSeatClass.priceOriginal
    ) {
      return (selectedSeatClass.priceOriginal - selectedSeatClass.priceFlash) * quantity;
    }
    return 0;
  }, [selectedSeatClass, quantity]);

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

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clamp quantity when seat class (and its stock) changes
    setQuantity((q) => Math.min(Math.max(1, q), maxQuantity));
  }, [maxQuantity]);

  const updatePassenger = (index: number, field: keyof PassengerInput, value: string) => {
    setPassengers((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  };

  const selectSeatClass = (sc: SeatClassOption) => {
    setSelectedTicketItemId(String(sc.ticketItemId));
    setSubmitError(null);
  };

  const adjustQuantity = (delta: number) => {
    const nextQuantity = Math.min(maxQuantity, Math.max(1, quantity + delta));
    seatSelection.clampToQuantity(nextQuantity);
    setQuantity(nextQuantity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeatClass) {
      setSubmitError("Vui lòng chọn hạng ghế.");
      return;
    }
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
        ticketItemId: selectedSeatClass.ticketItemId,
        quantity,
        idempotencyKey: idempotencyKeyRef.current,
        paymentMethod,
        deliveryMethod,
        recipientName,
        recipientContact,
        passengers: passengers.map((p, idx) => ({
          passengerName: p.passengerName,
          passengerId: p.passengerId,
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

  const backToResultsHref =
    origin && destination && date
      ? `/trips?${new URLSearchParams({ origin, destination, date, page: "1" }).toString()}`
      : "/";

  if (authLoading || (!isAuthenticated && !authLoading)) {
    return <Spinner label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <EmptyState
          icon={TrainFront}
          title="Không tìm thấy chuyến tàu"
          description="Chuyến tàu này có thể đã hết chỗ hoặc đường dẫn không hợp lệ. Vui lòng tìm kiếm lại."
          action={
            <Link
              href={backToResultsHref}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              Quay lại kết quả tìm kiếm
            </Link>
          }
        />
      </div>
    );
  }

  if (loadError && !trip) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={loadError} />
      </div>
    );
  }

  if (!trip) {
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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backToResultsHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách chuyến tàu
        </Link>
        <span className="text-xs text-muted-foreground">
          {trip.originName} &rarr; {trip.destinationName}
        </span>
      </div>

      <BookingStepper currentStep={2} />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main booking column */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Trip Summary Banner Card */}
          <Card>
            <CardHeader className="flex-row items-center justify-between bg-surface-muted/70">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-navy px-2.5 py-1 font-mono text-xs font-bold text-white">
                  <TrainFront className="h-3.5 w-3.5 text-accent" />
                  {trip.trainName}
                </span>
                <CardTitle>Thông tin hành trình</CardTitle>
              </div>
              <Badge variant="info">{formatDuration(trip.departureTime, trip.arrivalTime)}</Badge>
            </CardHeader>
            <CardContent className="p-5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div>
                  <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
                    {formatTime(trip.departureTime)}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    {trip.originName} ({trip.originCode})
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(trip.departureTime)}</p>
                </div>
                <div className="flex flex-col items-center text-muted-foreground">
                  <Clock className="h-4 w-4 text-primary" />
                  <ArrowRight className="mt-1 h-4 w-4 text-accent" />
                </div>
                <div className="text-right">
                  <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
                    {formatTime(trip.arrivalTime)}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    {trip.destinationName} ({trip.destinationCode})
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(trip.arrivalTime)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Step A: Seat class & seat map selection */}
          <Card>
            <CardHeader>
              <CardTitle>1. Chọn hạng ghế &amp; chỗ ngồi</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {trip.seatClasses.map((sc) => {
                  const isFlash = sc.priceFlash > 0 && sc.priceFlash !== sc.priceOriginal;
                  const price = isFlash ? sc.priceFlash : sc.priceOriginal;
                  const selected = String(sc.ticketItemId) === selectedTicketItemId;
                  const soldOut = sc.stockAvailable <= 0;
                  return (
                    <button
                      key={String(sc.ticketItemId)}
                      type="button"
                      disabled={soldOut}
                      onClick={() => selectSeatClass(sc)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all",
                        selected
                          ? "border-primary bg-primary-light/70 ring-2 ring-primary/20"
                          : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
                        soldOut && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                          {selected && <Check className="h-4 w-4 text-primary" />}
                          {sc.seatClass}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isFlash && (
                            <Badge variant="accent">
                              <Zap className="h-3 w-3" />
                              Flash sale
                            </Badge>
                          )}
                          <span
                            className={cn(
                              "text-xs",
                              soldOut
                                ? "font-semibold text-danger"
                                : sc.stockAvailable <= 5
                                  ? "font-semibold text-warning"
                                  : "text-muted-foreground",
                            )}
                          >
                            {soldOut ? "Hết chỗ" : `Còn ${sc.stockAvailable} chỗ`}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-bold tabular-nums text-accent-hover">
                          {formatVnd(price)}
                        </p>
                        {isFlash && (
                          <p className="text-xs text-muted-foreground line-through">
                            {formatVnd(sc.priceOriginal)}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedSeatClass && (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Số lượng hành khách</p>
                      <p className="text-xs text-muted-foreground">
                        Tối đa {maxQuantity} vé cho hạng {selectedSeatClass.seatClass}
                      </p>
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

                  <SeatMap
                    seats={seatSelection.seats}
                    loading={seatSelection.loading}
                    error={seatSelection.error}
                    quantity={quantity}
                    selectedSeats={seatSelection.selectedSeats}
                    autoAssign={seatSelection.autoAssign}
                    seatClassName={selectedSeatClass.seatClass}
                    takenNotice={seatSelection.takenNotice}
                    onToggleSeat={seatSelection.toggleSeat}
                    onClearSeats={seatSelection.clearSeats}
                    onAutoAssignChange={seatSelection.setAutoAssign}
                    onRefresh={seatSelection.refreshSeats}
                  />
                </>
              )}
            </CardContent>
          </Card>

          {selectedSeatClass && (
            <>
              {/* Step B: Contact / Recipient */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-primary" />
                    2. Thông tin người nhận vé
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="recipientName">Họ và tên người nhận</Label>
                    <Input
                      id="recipientName"
                      required
                      placeholder="VD: Nguyễn Văn An"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="recipientContact">Số điện thoại hoặc Email</Label>
                    <Input
                      id="recipientContact"
                      required
                      value={recipientContact}
                      onChange={(e) => setRecipientContact(e.target.value)}
                      placeholder="VD: 0901234567 hoặc email"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Step C: Passengers */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary" />
                    3. Danh sách hành khách ({passengers.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {passengers.map((p, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-muted p-4 sm:grid-cols-2"
                    >
                      <div className="col-span-1 flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-primary sm:col-span-2">
                        <span>Hành khách {idx + 1}</span>
                        <div className="flex items-center gap-2 font-normal normal-case">
                          <span className="text-muted-foreground">
                            {selectedSeatClass.seatClass}
                          </span>
                          <AssignedSeatBadge
                            seatNumber={seatSelection.selectedSeats[idx]}
                            autoAssign={seatSelection.effectiveAutoAssign}
                          />
                        </div>
                      </div>
                      <div>
                        <Label className="text-xs">Họ và tên trên vé</Label>
                        <Input
                          required
                          placeholder="Nhập đúng theo CCCD/CMND"
                          value={p.passengerName}
                          onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Số CMND / CCCD / Hộ chiếu</Label>
                        <Input
                          required
                          placeholder="VD: 079099001234"
                          value={p.passengerId}
                          onChange={(e) => updatePassenger(idx, "passengerId", e.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Step D: Payment & Delivery */}
              <Card>
                <CardHeader>
                  <CardTitle>4. Thanh toán &amp; hình thức nhận vé</CardTitle>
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
            </>
          )}
        </div>

        {/* Sticky Fare Summary Sidebar */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-24 border-primary/20">
            <CardHeader className="bg-navy text-white rounded-t-xl">
              <CardTitle className="text-white">Tóm tắt đặt vé</CardTitle>
              <p className="text-xs text-white/75">
                Kiểm tra kỹ thông tin trước khi tạo đơn giữ chỗ
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <ErrorBanner message={submitError} />

              <div className="rounded-xl bg-surface-muted p-3.5 text-sm">
                <div className="flex items-center justify-between font-bold text-foreground">
                  <span>{trip.originName}</span>
                  <ArrowRight className="h-4 w-4 text-accent" />
                  <span>{trip.destinationName}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tàu <strong className="text-foreground">{trip.trainName}</strong> &middot; Khởi
                  hành {formatDate(trip.departureTime)}
                </p>
              </div>

              {selectedSeatClass ? (
                <>
                  <dl className="flex flex-col gap-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">Hạng ghế</dt>
                      <dd className="font-semibold text-foreground">
                        {selectedSeatClass.seatClass}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">Đơn giá</dt>
                      <dd className="font-mono font-semibold text-foreground">
                        {formatVnd(effectivePrice)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">Số lượng</dt>
                      <dd className="font-semibold text-foreground">&times; {quantity} vé</dd>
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

                  <SeatValidationAlert seatSelection={seatSelection} />

                  <Button
                    type="submit"
                    variant="accent"
                    disabled={submitting || !seatSelection.isSeatsReady}
                    loading={submitting}
                    size="lg"
                    className="w-full"
                  >
                    {!submitting && <Send className="h-4 w-4" />}
                    {submitting ? "Đang tạo đơn giữ chỗ..." : "Xác nhận & Tiếp tục thanh toán"}
                  </Button>

                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 text-success" />
                    <span>Giữ chỗ tự động bằng khóa idempotency an toàn</span>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  Vui lòng chọn một hạng ghế ở cột bên trái để xem tổng chi phí và điền thông tin
                  hành khách.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
