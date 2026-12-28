"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Clock, CreditCard, Package, PartyPopper, RefreshCw, ShieldCheck, TicketCheck, Truck, X } from "lucide-react";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import { isoDay } from "@/lib/date-range";
import type { OrderDetail, PassengerDetail, PaymentMethod, PlaceOrderResponse } from "@/types/api";
import { replacedBy, returnedByCustomer, ticketState } from "@/lib/fares";
import { isTerminalOrderStatus } from "@/lib/format";
import { useFormat } from "@/i18n/use-format";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { BookingStepper } from "@/components/BookingStepper";
import { ExchangeTickets } from "@/components/ExchangeTickets";
import { ReturnTickets } from "@/components/ReturnTickets";
import { TicketQrCodes } from "@/components/TicketQrCodes";
import {
  PaymentMethodSelector,
  paymentMethodLabel,
  statusLabel,
} from "@/components/PaymentDeliverySelector";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Td,
  Th,
} from "@/components/ui/Table";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const POLL_INTERVAL_MS = 3000;

const FAILED_STATUSES = new Set(["CANCELLED", "EXPIRED", "FAILED"]);

const STEPS: ReadonlyArray<{ key: string; label: MessageKey; icon: typeof Check }> = [
  { key: "created", label: "checkout.steps.created", icon: Check },
  { key: "payment", label: "checkout.steps.payment", icon: CreditCard },
  { key: "inventory", label: "checkout.steps.inventory", icon: Package },
  { key: "shipping", label: "checkout.steps.shipping", icon: Truck },
  { key: "completed", label: "checkout.steps.completed", icon: PartyPopper },
];

function dayAfter(departureTime: string | undefined): string {
  const [y, m, d] = (departureTime ?? "").slice(0, 10).split("-").map(Number);
  return isoDay(y ? new Date(y, m - 1, d + 1) : new Date());
}

function TicketStateNote({ ticket }: { ticket: PassengerDetail }) {
  const { t } = useI18n();
  const { formatVnd } = useFormat();
  const state = ticketState(ticket);
  if (state === "valid") return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-normal text-muted-foreground">
      <Badge variant={state === "used" ? "success" : "neutral"}>{t(`checkout.ticketState.${state}`)}</Badge>
      {state === "returned" && Number(ticket.refundAmount) > 0 && formatVnd(ticket.refundAmount!)}
      {ticket.exchangedTo && (
        <Link href={`/checkout/${ticket.exchangedTo}`} className="font-mono text-primary hover:underline">
          {ticket.exchangedTo}
        </Link>
      )}
    </span>
  );
}

function computeStepIndex(order: OrderDetail): number {
  const status = order.status?.toUpperCase() ?? "";
  if (status === "COMPLETED") return STEPS.length - 1;

  let idx = 0; // created
  const paymentDone =
    (order.paymentStatus && !/pending/i.test(order.paymentStatus)) || status !== "CREATED";
  if (paymentDone) idx = 1;

  const sagaText = `${order.sagaStep ?? ""} ${order.sagaStatus ?? ""}`.toLowerCase();
  const inventoryDone =
    paymentDone &&
    (/invent|stock|reserved|shipping|ship|complete/.test(sagaText) ||
      !!order.shippingStatus ||
      !!order.trackingCode);
  if (inventoryDone) idx = 2;

  const shippingDone = inventoryDone && (!!order.shippingStatus || !!order.trackingCode);
  if (shippingDone) idx = 3;

  return idx;
}

export default function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const { orderNumber } = use(params);
  /** "success" or "failed" when coming back from the VNPAY or MoMo page. */
  const { payment: paymentResult } = use(searchParams);
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  /** The other half of a round trip. */
  const [pair, setPair] = useState<OrderDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VNPAY");
  const [payError, setPayError] = useState<string | null>(null);
  const [payMessage, setPayMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const loadOrder = useCallback(async () => {
    try {
      const data = await apiGet<OrderDetail>(`/orders/${orderNumber}`);
      setOrder(data);
      setPair(data.pairedOrder ? await apiGet<OrderDetail>(`/orders/${data.pairedOrder}`) : null);
      setLoadError(null);
      if (isTerminalOrderStatus(data.status) && timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    } catch (err) {
      setLoadError(getErrorMessage(err));
    }
  }, [orderNumber]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch + polling setup, intentional
    loadOrder();
    timerRef.current = setInterval(loadOrder, POLL_INTERVAL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loadOrder]);

  const canPayForCountdown = order?.status === "CREATED";
  useEffect(() => {
    if (!canPayForCountdown) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the tick immediately, then every second
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [canPayForCountdown]);

  const remainingMs =
    now !== null && order?.paymentDeadline
      ? new Date(order.paymentDeadline).getTime() - now
      : null;
  const countdownLabel =
    remainingMs !== null
      ? remainingMs > 0
        ? `${Math.floor(remainingMs / 60000)
            .toString()
            .padStart(2, "0")}:${Math.floor((remainingMs % 60000) / 1000)
            .toString()
            .padStart(2, "0")}`
        : "00:00"
      : null;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    setPayMessage(null);
    setPaying(true);
    try {
      const res = await apiPost<PlaceOrderResponse>(`/orders/${orderNumber}/pay`, {
        paymentMethod,
        returnUrl: `${window.location.origin}/checkout/${orderNumber}`,
      });
      if (res.accepted && res.paymentUrl) {
        window.location.assign(res.paymentUrl);
        return;
      }
      if (!res.accepted) {
        setPayError(res.message || res.failureCode || t("checkout.payNotAccepted"));
      } else {
        setPayMessage(res.message || t("checkout.paySent"));
      }
      await loadOrder();
    } catch (err) {
      setPayError(getErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const failed = useMemo(() => FAILED_STATUSES.has(order?.status?.toUpperCase() ?? ""), [order]);
  const completed = useMemo(() => order?.status?.toUpperCase() === "COMPLETED", [order]);
  const stepIndex = useMemo(() => (order ? computeStepIndex(order) : 0), [order]);

  if (loadError && !order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={loadError} />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <SkeletonCard />
      </div>
    );
  }

  const canPay = order.status === "CREATED";
  const newOrder = failed ? replacedBy(order) : "";
  const returned = failed && returnedByCustomer(order);
  /** Paying either half of a round trip pays both. */
  const paidTogether = canPay && pair?.status === "CREATED";
  const total = Number(order.totalAmount) + (paidTogether ? Number(pair.totalAmount) : 0);
  const [firstTicket] = order.passengers;
  const isTerminal = isTerminalOrderStatus(order.status);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <BookingStepper currentStep={completed ? 4 : 3} failed={failed} />

      {/* Top Status Banner */}
      {completed ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-success/30 bg-success-light p-5 text-success sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <h1 className="text-lg font-semibold">{t("checkout.banner.successTitle")}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("checkout.banner.successBodyPrefix")}{" "}
                <strong className="font-mono">{order.orderNumber}</strong>{" "}
                {t("checkout.banner.successBodySuffix")}
              </p>
            </div>
          </div>
          <Link
            href="/orders"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-navy px-4 text-sm font-medium text-white hover:bg-navy-dark"
          >
            <TicketCheck className="h-4 w-4" />
            {t("checkout.banner.viewMyOrders")}
          </Link>
        </div>
      ) : newOrder ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center">
          <h1 className="text-lg font-semibold text-foreground">{t("checkout.exchange.replacedBy")}</h1>
          <Link href={`/checkout/${newOrder}`} className="text-sm font-semibold text-primary hover:underline">
            {t("checkout.exchange.openNew")} {newOrder}
          </Link>
        </div>
      ) : failed ? (
        <div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-light p-5 text-danger">
          <AlertCircle className="mt-0.5 h-6 w-6 shrink-0" />
          <div>
            <h1 className="text-lg font-semibold">
              {returned ? t("checkout.returnTicket.done") : t("checkout.banner.failedTitle", { status: statusLabel(t, order.status) })}
            </h1>
            {!returned && (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("checkout.banner.failedBodyPrefix")}{" "}
                <strong className="font-mono">{order.orderNumber}</strong>{" "}
                {t("checkout.banner.failedBodySuffix", { status: statusLabel(t, order.status) })}
              </p>
            )}
          </div>
        </div>
      ) : canPay ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface p-5 text-foreground">
          <div className="flex items-start gap-3">
            <Clock className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
            <div>
              <h1 className="text-lg font-semibold">{t("checkout.banner.awaitingTitle")}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("checkout.banner.awaitingBody")}{" "}
                <strong className="font-mono">{order.orderNumber}</strong>.
              </p>
            </div>
          </div>
          {countdownLabel && (
            <div className="shrink-0 rounded-lg bg-surface-hover px-4 py-2 text-center">
              <p className="text-xs text-muted-foreground">
                {t("checkout.banner.holdRemaining")}
              </p>
              <p className="font-mono text-xl font-medium tabular-nums">{countdownLabel}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-5 text-foreground">
          <RefreshCw className="mt-1 h-5 w-5 shrink-0 animate-spin text-muted-foreground" strokeWidth={1.5} />
          <div>
            <h1 className="text-lg font-semibold">{t("checkout.banner.processingTitle")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("checkout.banner.processingBody", { seconds: POLL_INTERVAL_MS / 1000 })}
            </p>
          </div>
        </div>
      )}

      <ErrorBanner message={loadError} />
      {failed && paymentResult === "success" && <ErrorBanner message={t("checkout.payRefunded")} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Fulfillment Saga + Passengers + Details */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {completed && <TicketQrCodes passengers={order.passengers} />}

          {/* 5-step Saga Fulfillment Pipeline */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  {t("checkout.progress.order")} <span className="font-mono">{order.orderNumber}</span>
                </CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("checkout.progress.subtitle")}
                </p>
              </div>
              <Badge variant={statusBadgeVariant(order.status)}>{statusLabel(t, order.status)}</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 p-5">
              <ol className="flex items-center">
                {STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const reached = idx <= stepIndex;
                  const isFailurePoint = failed && idx === stepIndex;
                  const isLast = idx === STEPS.length - 1;
                  return (
                    <li key={step.key} className="flex flex-1 items-center last:flex-none">
                      <div className="flex flex-col items-center gap-1.5">
                        <div
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors",
                            isFailurePoint
                              ? "border-danger bg-danger-light text-danger"
                              : reached
                                ? "border-foreground bg-foreground text-background"
                                : "border-border bg-surface text-muted-foreground",
                          )}
                        >
                          {isFailurePoint ? (
                            <X className="h-4 w-4" />
                          ) : (
                            <Icon className="h-4 w-4" />
                          )}
                        </div>
                        <span
                          className={cn(
                            "hidden text-xs font-semibold sm:block",
                            reached ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {t(step.label)}
                        </span>
                      </div>
                      {!isLast && (
                        <div
                          className={cn(
                            "mx-1 h-0.5 flex-1 rounded-full transition-colors",
                            idx < stepIndex ? "bg-primary" : "bg-border",
                          )}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>

              {!isTerminal && (
                <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  <span>
                    {t("checkout.progress.polling", { seconds: POLL_INTERVAL_MS / 1000 })}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Passengers Itinerary Table */}
          <Card>
            <CardHeader>
              <CardTitle>
                {t("checkout.passengers.title", { count: order.passengers.length })}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <TableContainer className="rounded-none border-0 shadow-none">
                <Table>
                  <TableHead>
                    <tr>
                      <Th>{t("checkout.passengers.passenger")}</Th>
                      <Th>{t("checkout.passengers.seat")}</Th>
                      <Th>{t("checkout.passengers.route")}</Th>
                      <Th>{t("checkout.passengers.departure")}</Th>
                      <Th>{t("checkout.passengers.price")}</Th>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {order.passengers.map((p, idx) => (
                      <TableRow key={idx}>
                        <Td className="font-semibold">
                          {p.passengerName}
                          {p.passengerType && p.passengerType !== "ADULT" && (
                            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                              {t(`booking.passengerType.${p.passengerType}`)}
                            </span>
                          )}
                          <TicketStateNote ticket={p} />
                        </Td>
                        <Td>
                          {[p.seatClass, p.seatNumber].filter(Boolean).join(" ") || "—"}
                        </Td>
                        <Td>
                          {p.departureStation && p.arrivalStation ? `${p.departureStation} → ${p.arrivalStation}` : "—"}
                        </Td>
                        <Td className="text-xs text-muted-foreground">
                          {formatDate(p.departureTime)}
                        </Td>
                        <Td className="whitespace-nowrap font-medium">
                          {formatVnd(p.ticketPrice)}
                        </Td>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          {/* Technical / Order metadata */}
          <Card>
            <CardHeader>
              <CardTitle>{t("checkout.info.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.orderDate")}</dt>
                  <dd className="font-medium text-foreground">{formatDate(order.orderDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.quantity")}</dt>
                  <dd className="font-medium text-foreground">
                    {t("checkout.info.ticketCount", { count: order.quantity })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.paymentStatus")}</dt>
                  <dd className="mt-0.5">
                    <Badge variant={statusBadgeVariant(order.paymentStatus)}>
                      {statusLabel(t, order.paymentStatus)}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.paymentMethod")}</dt>
                  <dd className="font-medium text-foreground">
                    {paymentMethodLabel(t, order.paymentMethod)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.shippingStatus")}</dt>
                  <dd className="mt-0.5">
                    <Badge variant={statusBadgeVariant(order.shippingStatus)}>
                      {statusLabel(t, order.shippingStatus)}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.trackingCode")}</dt>
                  <dd className="font-mono text-xs font-semibold text-foreground">
                    {order.trackingCode || "-"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">{t("checkout.info.saga")}</dt>
                  <dd className="font-mono text-xs text-foreground">
                    {order.sagaStep || "-"} / {order.sagaStatus || "-"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Payment Action / Summary */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-24">
            <CardHeader>
              <CardTitle>{t("checkout.pay.title")}</CardTitle>
              <p className="font-mono text-xs text-muted-foreground">{order.orderNumber}</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 p-5">
              <div className="flex items-baseline justify-between rounded-xl bg-surface-muted p-4">
                <span className="text-sm font-semibold text-muted-foreground">
                  {t(paidTogether ? "checkout.pair.totalBoth" : "checkout.pay.total")}
                </span>
                <span className="text-2xl font-medium tabular-nums text-foreground">
                  {formatVnd(total)}
                </span>
              </div>

              {order.exchangeOf && (
                <p className="text-sm text-muted-foreground">
                  {t("checkout.exchange.replaces")}{" "}
                  <Link href={`/checkout/${order.exchangeOf}`} className="font-mono font-medium text-primary hover:underline">
                    {order.exchangeOf}
                  </Link>
                </p>
              )}
              {pair && (
                <div className="flex flex-col gap-1 rounded-lg border border-border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{t("checkout.pair.title")}</span>
                    <Badge variant={statusBadgeVariant(pair.status)}>{statusLabel(t, pair.status)}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/checkout/${pair.orderNumber}`} className="text-primary hover:underline">
                      {t("checkout.pair.other")}: {pair.passengers[0]?.departureStation} → {pair.passengers[0]?.arrivalStation}
                    </Link>
                    <span className="tabular-nums">{formatVnd(pair.totalAmount)}</span>
                  </div>
                  {paidTogether && <p className="text-xs text-muted-foreground">{t("checkout.pair.paidTogether")}</p>}
                </div>
              )}
              {canPay && !order.pairedOrder && !order.exchangeOf && firstTicket?.departureStation && firstTicket.arrivalStation && (
                <Link
                  href={`/trips?${new URLSearchParams({
                    origin: firstTicket.arrivalStation,
                    destination: firstTicket.departureStation,
                    date: dayAfter(firstTicket.departureTime),
                    pair: order.orderNumber,
                  })}`}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border-strong bg-surface text-sm font-semibold text-foreground hover:bg-surface-hover"
                >
                  {t("checkout.pair.add")}
                </Link>
              )}

              {canPay ? (
                <form onSubmit={handlePay} className="flex flex-col gap-4">
                  <ErrorBanner
                    message={payError ?? (paymentResult === "failed" && !paying ? t("checkout.payFailed") : null)}
                  />
                  <SuccessBanner message={payMessage} />
                  <div>
                    <p className="mb-2 text-sm font-semibold text-foreground">
                      {t("checkout.pay.chooseMethod")}
                    </p>
                    <PaymentMethodSelector
                      value={paymentMethod}
                      onChange={setPaymentMethod}
                      columns={2}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    loading={paying}
                    className="w-full"
                  >
                    {paying ? t("checkout.pay.paying") : t("checkout.pay.payNow")}
                  </Button>
                </form>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t("checkout.pay.orderStatus")}</span>
                    <Badge variant={statusBadgeVariant(order.status)}>{statusLabel(t, order.status)}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t("checkout.pay.payment")}</span>
                    <Badge variant={statusBadgeVariant(order.paymentStatus)}>
                      {statusLabel(t, order.paymentStatus)}
                    </Badge>
                  </div>
                  {order.trackingCode && (
                    <div className="rounded-lg border border-border bg-surface-muted p-3 text-xs">
                      <span className="text-muted-foreground">{t("checkout.info.trackingCodeColon")}</span>
                      <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                        {order.trackingCode}
                      </p>
                    </div>
                  )}
                  {failed && !newOrder && Number(order.refundAmount) > 0 && (
                    <p className="rounded-lg border border-border bg-surface-muted p-3 text-sm text-foreground">
                      {t(order.paymentMethod === "CASH" ? "checkout.returnTicket.refundedCash" : "checkout.returnTicket.refunded", {
                        amount: formatVnd(order.refundAmount ?? 0),
                      })}
                    </p>
                  )}
                  {completed && !order.exchangeOf && (
                    <>
                      <ExchangeTickets order={order} />
                      <ReturnTickets order={order} onReturned={loadOrder} />
                    </>
                  )}
                  <Link
                    href="/orders"
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-foreground hover:bg-surface-hover"
                  >
                    {t("checkout.pay.backToOrders")}
                  </Link>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                <span>{t("checkout.pay.secured")}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
