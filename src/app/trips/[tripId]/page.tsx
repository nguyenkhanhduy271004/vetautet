"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Clock, Minus, Plus, ShieldCheck, TrainFront, Zap } from "lucide-react";
import { ApiError, apiGet, getErrorMessage } from "@/lib/api-client";
import type { PassengerInput, SeatClassOption, TripSearchResult } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { usePlaceOrder } from "@/hooks/use-place-order";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { BookingStepper } from "@/components/BookingStepper";
import {
  AssignedSeatBadge,
  SeatMap,
  SeatSummaryRow,
  SeatValidationAlert,
} from "@/components/SeatMap";
import {
  DeliveryMethodSelector,
  PaymentMethodSelector,
} from "@/components/PaymentDeliverySelector";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { cn } from "@/components/ui/cn";
import { seatClassLabel } from "@/components/SeatMap";
import { useI18n } from "@/i18n/i18n-provider";

// Trip-linked tickets: the backend fills stations/time/seat class from the trip itself.
function emptyPassenger(): PassengerInput {
  return { passengerName: "", passengerId: "" };
}

export default function TripDetailPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { t } = useI18n();
  return (
    <Suspense fallback={<Spinner label={t("booking.detail.loadingTrip")} />}>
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
  const searchParams = useSearchParams();
  const { t } = useI18n();
  const { formatDate, formatDuration, formatTime, formatVnd } = useFormat();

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

  const checkingSession = useRequireAuth(`/trips/${tripId}?${searchParams.toString()}`);

  useEffect(() => {
    let cancelled = false;
    apiGet<TripSearchResult>(`/trips/${encodeURIComponent(tripId)}`)
      .then((match) => {
        if (cancelled) return;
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
        if (cancelled) return;
        if (err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 400)) setNotFound(true);
        else setLoadError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const selectedSeatClass = useMemo<SeatClassOption | null>(() => {
    if (!trip || !selectedTicketItemId) return null;
    return trip.seatClasses.find((sc) => String(sc.ticketItemId) === selectedTicketItemId) ?? null;
  }, [trip, selectedTicketItemId]);

  const maxQuantity = selectedSeatClass ? Math.max(1, selectedSeatClass.stockAvailable) : 1;

  const order = usePlaceOrder({
    ticketItemId: selectedSeatClass ? Number(selectedSeatClass.ticketItemId) : null,
    maxQuantity,
    emptyPassenger,
    messages: {
      missingItem: t("booking.detail.selectSeatClassError"),
      seatsNotReady: t("booking.detail.seatsNotReady"),
      notAccepted: t("booking.detail.orderNotAccepted"),
    },
  });
  const {
    quantity,
    adjustQuantity,
    passengers,
    updatePassenger,
    paymentMethod,
    setPaymentMethod,
    deliveryMethod,
    setDeliveryMethod,
    recipientName,
    setRecipientName,
    recipientContact,
    setRecipientContact,
    seatSelection,
    submitting,
    submitError,
    setSubmitError,
  } = order;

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

  const selectSeatClass = (sc: SeatClassOption) => {
    setSelectedTicketItemId(String(sc.ticketItemId));
    setSubmitError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void order.submit();
  };

  const backToResultsHref =
    origin && destination && date
      ? `/trips?${new URLSearchParams({ origin, destination, date, page: "1" }).toString()}`
      : "/";

  if (checkingSession) {
    return <Spinner label={t("booking.detail.checkingSession")} />;
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <EmptyState
          icon={TrainFront}
          title={t("booking.detail.notFoundTitle")}
          description={t("booking.detail.notFoundDescription")}
          action={
            <Link
              href={backToResultsHref}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              {t("booking.detail.backToResults")}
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
          {t("booking.detail.backToList")}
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
            <CardHeader className="flex-row items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border-strong px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                  {trip.trainName}
                </span>
                <CardTitle>{t("booking.detail.journeyInfo")}</CardTitle>
              </div>
              <Badge variant="info">{formatDuration(trip.departureTime, trip.arrivalTime)}</Badge>
            </CardHeader>
            <CardContent className="p-5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatTime(trip.departureTime)}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    {trip.originName} ({trip.originCode})
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(trip.departureTime)}</p>
                </div>
                <div className="flex flex-col items-center text-muted-foreground">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <ArrowRight className="mt-1 h-4 w-4 text-muted-foreground" />
                </div>
                <div className="text-right">
                  <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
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
              <CardTitle>{t("booking.detail.stepSeat")}</CardTitle>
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
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors",
                        selected
                          ? "border-foreground/50 bg-surface-muted"
                          : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
                        soldOut && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                          {selected && <Check className="h-4 w-4 text-muted-foreground" />}
                          {seatClassLabel(t, sc.seatClass)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isFlash && (
                            <Badge variant="accent">
                              <Zap className="h-3 w-3" />
                              {t("booking.detail.flashSale")}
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
                            {soldOut ? t("booking.detail.soldOut") : t("booking.detail.seatsLeft", { count: sc.stockAvailable })}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-medium tabular-nums text-foreground">
                          {formatVnd(price)}
                        </p>
                        {isFlash && (
                          <p className="text-xs text-muted-foreground line-through tabular-nums">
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
                      <p className="text-sm font-semibold text-foreground">{t("booking.detail.passengerCount")}</p>
                      <p className="text-xs text-muted-foreground">
                        {t("booking.detail.maxTickets", {
                          max: maxQuantity,
                          seatClass: seatClassLabel(t, selectedSeatClass.seatClass),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 rounded-lg border border-border-strong bg-surface p-1">
                      <button
                        type="button"
                        onClick={() => adjustQuantity(-1)}
                        disabled={quantity <= 1}
                        aria-label={t("booking.detail.decrease")}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-8 text-center font-mono text-sm font-semibold text-foreground">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQuantity(1)}
                        disabled={quantity >= maxQuantity}
                        aria-label={t("booking.detail.increase")}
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
                  <CardTitle>{t("booking.detail.stepRecipient")}</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="recipientName">{t("booking.detail.recipientName")}</Label>
                    <Input
                      id="recipientName"
                      required
                      placeholder={t("booking.detail.recipientNamePlaceholder")}
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="recipientContact">{t("booking.detail.recipientContact")}</Label>
                    <Input
                      id="recipientContact"
                      required
                      value={recipientContact}
                      onChange={(e) => setRecipientContact(e.target.value)}
                      placeholder={t("booking.detail.recipientContactPlaceholder")}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Step C: Passengers */}
              <Card>
                <CardHeader>
                  <CardTitle>{t("booking.detail.stepPassengers", { count: passengers.length })}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {passengers.map((p, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-muted p-4 sm:grid-cols-2"
                    >
                      <div className="col-span-1 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-primary sm:col-span-2">
                        <span>{t("booking.detail.passengerN", { n: idx + 1 })}</span>
                        <div className="flex items-center gap-2 font-normal normal-case">
                          <span className="text-muted-foreground">
                            {seatClassLabel(t, selectedSeatClass.seatClass)}
                          </span>
                          <AssignedSeatBadge
                            seatNumber={seatSelection.selectedSeats[idx]}
                            autoAssign={seatSelection.effectiveAutoAssign}
                          />
                        </div>
                      </div>
                      <div>
                        <Label className="text-xs">{t("booking.detail.passengerName")}</Label>
                        <Input
                          required
                          placeholder={t("booking.detail.passengerNamePlaceholder")}
                          value={p.passengerName}
                          onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">{t("booking.detail.passengerId")}</Label>
                        <Input
                          required
                          placeholder={t("booking.detail.passengerIdPlaceholder")}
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
                  <CardTitle>{t("booking.detail.stepPayment")}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                  <div>
                    <Label className="mb-2">{t("booking.detail.paymentMethod")}</Label>
                    <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
                  </div>
                  <div>
                    <Label className="mb-2">{t("booking.detail.deliveryMethod")}</Label>
                    <DeliveryMethodSelector value={deliveryMethod} onChange={setDeliveryMethod} />
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* Sticky Fare Summary Sidebar */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-24">
            <CardHeader>
              <CardTitle>{t("booking.detail.summaryTitle")}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {t("booking.detail.summaryHint")}
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <ErrorBanner message={submitError} />

              <div className="rounded-xl bg-surface-muted p-3.5 text-sm">
                <div className="flex items-center justify-between font-semibold text-foreground">
                  <span>{trip.originName}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  <span>{trip.destinationName}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("booking.detail.train")} <strong className="text-foreground">{trip.trainName}</strong> &middot;{" "}
                  {t("booking.detail.departsOn", { date: formatDate(trip.departureTime) })}
                </p>
              </div>

              {selectedSeatClass ? (
                <>
                  <dl className="flex flex-col gap-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">{t("booking.detail.seatClass")}</dt>
                      <dd className="font-semibold text-foreground">
                        {seatClassLabel(t, selectedSeatClass.seatClass)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">{t("booking.detail.unitPrice")}</dt>
                      <dd className="font-medium text-foreground tabular-nums">
                        {formatVnd(effectivePrice)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-muted-foreground">{t("booking.detail.quantity")}</dt>
                      <dd className="font-semibold text-foreground">{t("booking.detail.quantityValue", { count: quantity })}</dd>
                    </div>
                    <SeatSummaryRow
                      effectiveAutoAssign={seatSelection.effectiveAutoAssign}
                      selectedSeats={seatSelection.selectedSeats}
                    />
                    {flashSavings > 0 && (
                      <div className="flex items-center justify-between text-success">
                        <dt>{t("booking.detail.flashSavings")}</dt>
                        <dd className="font-medium tabular-nums">-{formatVnd(flashSavings)}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex items-baseline justify-between border-t border-border pt-4">
                    <span className="text-sm font-semibold text-foreground">{t("booking.detail.total")}</span>
                    <span className="text-2xl font-medium tabular-nums text-foreground">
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
                    {submitting ? t("booking.detail.submitting") : t("booking.detail.submit")}
                  </Button>

                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span>{t("booking.detail.idempotencyNote")}</span>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  {t("booking.detail.selectSeatClassHint")}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
