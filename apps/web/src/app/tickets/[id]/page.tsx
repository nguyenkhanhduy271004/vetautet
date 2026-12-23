"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, Minus, Package, Plus, ShieldCheck, Zap } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { PassengerInput, TicketDetail } from "@/types/api";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useI18n } from "@/i18n/i18n-provider";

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

export default function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const checkingSession = useRequireAuth(`/tickets/${id}`);

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [terminalId, setTerminalId] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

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

  const maxQuantity = ticket ? Math.max(1, ticket.stockAvailable) : 1;

  const order = usePlaceOrder({
    ticketItemId: ticket ? Number(ticket.id) : null,
    maxQuantity,
    emptyPassenger,
    messages: {
      missingItem: t("tickets.detail.orderNotAccepted"),
      seatsNotReady: t("tickets.detail.seatsRequired"),
      notAccepted: t("tickets.detail.orderNotAccepted"),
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
  } = order;

  const effectivePrice = useMemo(() => {
    if (!ticket) return 0;
    return ticket.priceFlash > 0 ? ticket.priceFlash : ticket.priceOriginal;
  }, [ticket]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void order.submit({ terminalId, orderNotes });
  };

  if (checkingSession) {
    return <Spinner label={t("tickets.detail.checkingSession")} />;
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
          {t("tickets.detail.backToList")}
        </Link>
        <span className="font-mono text-xs text-muted-foreground">{t("tickets.detail.ticketCode", { id: ticket.id })}</span>
      </div>

      <BookingStepper currentStep={2} />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main form column */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-xl">{ticket.name}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{ticket.description}</p>
                </div>
                <Badge variant={ticket.status !== 0 ? "success" : "neutral"}>
                  {ticket.status !== 0 ? t("tickets.status.onSale") : t("tickets.status.paused")}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {isFlash && (
                    <Badge variant="accent" className="mb-1.5">
                      <Zap className="h-3 w-3" />
                      {t("tickets.detail.flashPrice")}
                    </Badge>
                  )}
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl font-medium tabular-nums text-foreground">
                      {formatVnd(effectivePrice)}
                    </span>
                    {isFlash && (
                      <span className="text-sm text-muted-foreground line-through tabular-nums">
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
                    aria-label={t("tickets.detail.decreaseQuantity")}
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
                    aria-label={t("tickets.detail.increaseQuantity")}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Package className="h-3.5 w-3.5" /> {t("tickets.detail.stockRemaining")}
                  </span>
                  <span className="font-semibold text-foreground">
                    {ticket.stockAvailable} / {ticket.stockInitial}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover">
                  <div
                    className="h-full rounded-full bg-foreground/70 transition-colors"
                    style={{ width: `${stockRatio * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>
                  {t("tickets.detail.saleWindow", {
                    start: formatDate(ticket.saleStartTime),
                    end: formatDate(ticket.saleEndTime),
                  })}
                </span>
              </div>
            </CardContent>
          </Card>

          {ticket.stockAvailable > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("tickets.detail.chooseSeats")}</CardTitle>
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
              <CardTitle>{t("tickets.detail.recipientSection")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="recipientName">{t("tickets.detail.recipientName")}</Label>
                <Input
                  id="recipientName"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder={t("tickets.detail.recipientNamePlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="recipientContact">{t("tickets.detail.contact")}</Label>
                <Input
                  id="recipientContact"
                  required
                  value={recipientContact}
                  onChange={(e) => setRecipientContact(e.target.value)}
                  placeholder={t("tickets.detail.contactPlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="terminalId">
                  {t("tickets.detail.terminalId")}{" "}
                  <span className="font-normal text-muted-foreground">{t("tickets.detail.optional")}</span>
                </Label>
                <Input
                  id="terminalId"
                  value={terminalId}
                  onChange={(e) => setTerminalId(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="orderNotes">
                  {t("tickets.detail.orderNotes")}{" "}
                  <span className="font-normal text-muted-foreground">{t("tickets.detail.optional")}</span>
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
              <CardTitle>{t("tickets.detail.passengersSection", { count: passengers.length })}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {passengers.map((p, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-muted p-4 sm:grid-cols-3"
                >
                  <div className="col-span-1 text-xs font-semibold text-primary sm:col-span-3">
                    {t("tickets.detail.passengerN", { n: idx + 1 })}
                  </div>
                  <Input
                    required
                    placeholder={t("tickets.detail.fullName")}
                    value={p.passengerName}
                    onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                  />
                  <Input
                    required
                    placeholder={t("tickets.detail.idNumber")}
                    value={p.passengerId}
                    onChange={(e) => updatePassenger(idx, "passengerId", e.target.value)}
                  />
                  <Input
                    required
                    placeholder={t("tickets.detail.seatClass")}
                    value={p.seatClass}
                    onChange={(e) => updatePassenger(idx, "seatClass", e.target.value)}
                  />
                  <Input
                    required
                    placeholder={t("tickets.detail.departureStation")}
                    value={p.departureStation}
                    onChange={(e) => updatePassenger(idx, "departureStation", e.target.value)}
                  />
                  <Input
                    required
                    placeholder={t("tickets.detail.arrivalStation")}
                    value={p.arrivalStation}
                    onChange={(e) => updatePassenger(idx, "arrivalStation", e.target.value)}
                  />
                  <div
                    aria-label={t("tickets.detail.seatNumberOf", { n: idx + 1 })}
                    className="flex h-10 items-center justify-between rounded-lg border border-border bg-surface px-3 text-xs"
                  >
                    <span className="text-muted-foreground">{t("tickets.detail.seatNumber")}</span>
                    <AssignedSeatBadge
                      seatNumber={seatSelection.selectedSeats[idx]}
                      autoAssign={seatSelection.effectiveAutoAssign}
                      emptyLabel={t("tickets.detail.seatNotChosen")}
                      autoLabel={t("tickets.detail.seatAuto")}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-3">
                    <Label className="mb-1 text-xs text-muted-foreground">{t("tickets.detail.departureTime")}</Label>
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
              <CardTitle>{t("tickets.detail.paymentSection")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div>
                <Label className="mb-2">{t("tickets.detail.paymentMethod")}</Label>
                <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
              </div>
              <div>
                <Label className="mb-2">{t("tickets.detail.deliveryMethod")}</Label>
                <DeliveryMethodSelector value={deliveryMethod} onChange={setDeliveryMethod} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sticky Order Summary Sidebar */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-24">
            <CardHeader>
              <CardTitle>{t("tickets.detail.summary")}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-5">
              <ErrorBanner message={submitError} />

              <dl className="flex flex-col gap-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{t("tickets.detail.product")}</dt>
                  <dd className="text-right font-semibold text-foreground">{ticket.name}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t("tickets.detail.unitPrice")}</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {formatVnd(effectivePrice)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t("tickets.detail.quantity")}</dt>
                  <dd className="font-semibold text-foreground">&times; {quantity}</dd>
                </div>
                <SeatSummaryRow
                  effectiveAutoAssign={seatSelection.effectiveAutoAssign}
                  selectedSeats={seatSelection.selectedSeats}
                />
                {flashSavings > 0 && (
                  <div className="flex items-center justify-between text-success">
                    <dt>{t("tickets.detail.flashSavings")}</dt>
                    <dd className="font-medium tabular-nums">-{formatVnd(flashSavings)}</dd>
                  </div>
                )}
              </dl>

              <div className="flex items-baseline justify-between border-t border-border pt-4">
                <span className="text-sm font-semibold text-foreground">{t("tickets.detail.total")}</span>
                <span className="text-2xl font-medium tabular-nums text-foreground">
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
                {ticket.stockAvailable <= 0
                  ? t("tickets.detail.soldOut")
                  : submitting
                    ? t("tickets.detail.submitting")
                    : t("tickets.detail.submit")}
              </Button>

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                <span>{t("tickets.detail.secureRedirect")}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
