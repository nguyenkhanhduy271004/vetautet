"use client";

import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clock,
  Minus,
  Plus,
  Receipt,
  Send,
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
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/context/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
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
    <Suspense fallback={<Spinner label="Loading..." />}>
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

  const [trip, setTrip] = useState<TripSearchResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [selectedTicketItemId, setSelectedTicketItemId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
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

  const effectivePrice = useMemo(() => {
    if (!selectedSeatClass) return 0;
    return selectedSeatClass.priceFlash > 0
      ? selectedSeatClass.priceFlash
      : selectedSeatClass.priceOriginal;
  }, [selectedSeatClass]);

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
  };

  const adjustQuantity = (delta: number) => {
    setQuantity((q) => Math.min(maxQuantity, Math.max(1, q + delta)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeatClass) {
      setSubmitError("Vui lòng chọn hạng ghế.");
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
        passengers: passengers.map((p) => ({
          passengerName: p.passengerName,
          passengerId: p.passengerId,
        })),
      };
      const res = await apiPost<PlaceOrderResponse>("/orders", body);
      if (!res.accepted) {
        setSubmitError(res.message || res.failureCode || "Order was not accepted");
        return;
      }
      router.push(`/checkout/${res.orderNumber}`);
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || (!isAuthenticated && !authLoading)) {
    return <Spinner label="Checking session..." />;
  }

  if (notFound) {
    return (
      <EmptyState
        icon={TrainFront}
        title="Không tìm thấy chuyến tàu"
        description="Chuyến tàu này có thể đã hết hoặc đường dẫn không hợp lệ. Vui lòng tìm kiếm lại."
      />
    );
  }

  if (loadError && !trip) {
    return <ErrorBanner message={loadError} />;
  }

  if (!trip) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <SkeletonCard />
        </div>
        <div className="lg:col-span-3">
          <SkeletonCard />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <Card className="lg:sticky lg:top-20">
          <CardHeader>
            <div className="flex items-center gap-2">
              <TrainFront className="h-4 w-4 text-primary" />
              <CardTitle className="text-xl">{trip.trainName}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 text-sm">
              <div>
                <p className="text-lg font-bold text-foreground">{formatTime(trip.departureTime)}</p>
                <p className="text-muted-foreground">
                  {trip.originName} ({trip.originCode})
                </p>
              </div>
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span className="text-xs">{formatDuration(trip.departureTime, trip.arrivalTime)}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-foreground">{formatTime(trip.arrivalTime)}</p>
                <p className="text-muted-foreground">
                  {trip.destinationName} ({trip.destinationCode})
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-surface-hover px-3 py-2 text-sm text-muted-foreground">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Khởi hành {formatDate(trip.departureTime)} &rarr; Đến {formatDate(trip.arrivalTime)}
              </span>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Chọn hạng ghế
              </h3>
              <div className="flex flex-col gap-2">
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
                        "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-primary-light"
                          : "border-border bg-surface hover:bg-surface-hover",
                        soldOut && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                          {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                          {sc.seatClass}
                        </span>
                        {isFlash && (
                          <Badge variant="warning" className="w-fit">
                            <Zap className="h-3 w-3" />
                            Flash sale
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {soldOut ? "Hết chỗ" : `Còn ${sc.stockAvailable} chỗ`}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-foreground">{formatVnd(price)}</p>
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
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-3">
        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrainFront className="h-4 w-4 text-primary" />
                Đặt vé
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <ErrorBanner message={submitError} />

              {!selectedSeatClass ? (
                <p className="text-sm text-muted-foreground">
                  Vui lòng chọn một hạng ghế ở bên trái để tiếp tục.
                </p>
              ) : (
                <>
                  <section className="flex flex-col gap-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Số lượng &amp; tổng tiền
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <Label>Số lượng</Label>
                        <div className="flex h-10 items-center justify-between rounded-lg border border-border-strong bg-surface px-2">
                          <button
                            type="button"
                            onClick={() => adjustQuantity(-1)}
                            disabled={quantity <= 1}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="text-sm font-semibold text-foreground">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => adjustQuantity(1)}
                            disabled={quantity >= maxQuantity}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <Label>Tổng tiền</Label>
                        <div className="flex h-10 items-center rounded-lg bg-primary-light px-3 text-sm font-semibold text-primary">
                          {formatVnd(effectivePrice * quantity)}
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="paymentMethod">Phương thức thanh toán</Label>
                        <Select
                          id="paymentMethod"
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        >
                          <option value="CASH">Tiền mặt</option>
                          <option value="VNPAY">VNPay</option>
                          <option value="MOMO">MoMo</option>
                          <option value="CREDIT_CARD">Thẻ tín dụng</option>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="deliveryMethod">Hình thức nhận vé</Label>
                        <Select
                          id="deliveryMethod"
                          value={deliveryMethod}
                          onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                        >
                          <option value="E_TICKET">Vé điện tử</option>
                          <option value="POSTAL">Chuyển phát</option>
                        </Select>
                      </div>
                    </div>
                  </section>

                  <section className="flex flex-col gap-4 border-t border-border pt-5">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Receipt className="h-3.5 w-3.5" /> Người nhận
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="recipientName">Tên người nhận</Label>
                        <Input
                          id="recipientName"
                          required
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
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
                    </div>
                  </section>

                  <section className="flex flex-col gap-3 border-t border-border pt-5">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Users className="h-3.5 w-3.5" /> Hành khách ({passengers.length})
                    </h3>
                    {passengers.map((p, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-hover/50 p-3 sm:grid-cols-2"
                      >
                        <div className="col-span-1 text-xs font-semibold text-muted-foreground sm:col-span-2">
                          Hành khách {idx + 1}
                        </div>
                        <Input
                          required
                          placeholder="Họ và tên"
                          value={p.passengerName}
                          onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                          className="h-9"
                        />
                        <Input
                          required
                          placeholder="Số CMND/CCCD"
                          value={p.passengerId}
                          onChange={(e) => updatePassenger(idx, "passengerId", e.target.value)}
                          className="h-9"
                        />
                      </div>
                    ))}
                  </section>

                  <Button
                    type="submit"
                    disabled={submitting}
                    loading={submitting}
                    size="lg"
                    className="mt-1 w-full"
                  >
                    {!submitting && <Send className="h-4 w-4" />}
                    {submitting ? "Đang đặt vé..." : "Đặt vé"}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </form>
      </div>
    </div>
  );
}
