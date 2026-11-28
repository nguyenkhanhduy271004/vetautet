"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Check,
  CreditCard,
  Package,
  PartyPopper,
  Truck,
  X,
} from "lucide-react";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { OrderDetail, PaymentMethod, PlaceOrderResponse } from "@/types/api";
import { formatDate, formatVnd, isTerminalOrderStatus } from "@/lib/format";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Label } from "@/components/ui/Label";
import { Table, TableBody, TableContainer, TableHead, TableRow, Th, Td } from "@/components/ui/Table";

const POLL_INTERVAL_MS = 3000;

const FAILED_STATUSES = new Set(["CANCELLED", "EXPIRED", "FAILED"]);

const STEPS = [
  { key: "created", label: "Created", icon: Check },
  { key: "payment", label: "Payment", icon: CreditCard },
  { key: "inventory", label: "Inventory", icon: Package },
  { key: "shipping", label: "Shipping", icon: Truck },
  { key: "completed", label: "Completed", icon: PartyPopper },
] as const;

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
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = use(params);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [payError, setPayError] = useState<string | null>(null);
  const [payMessage, setPayMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadOrder = useCallback(async () => {
    try {
      const data = await apiGet<OrderDetail>(`/orders/${orderNumber}`);
      setOrder(data);
      setPaymentMethod((data.paymentMethod as PaymentMethod) || "CASH");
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

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    setPayMessage(null);
    setPaying(true);
    try {
      const res = await apiPost<PlaceOrderResponse>(`/orders/${orderNumber}/pay`, {
        paymentMethod,
      });
      if (!res.accepted) {
        setPayError(res.message || res.failureCode || "Payment was not accepted");
      } else {
        setPayMessage(res.message || "Payment submitted");
      }
      await loadOrder();
    } catch (err) {
      setPayError(getErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const failed = useMemo(() => FAILED_STATUSES.has(order?.status?.toUpperCase() ?? ""), [order]);
  const stepIndex = useMemo(() => (order ? computeStepIndex(order) : 0), [order]);

  if (loadError && !order) {
    return <ErrorBanner message={loadError} />;
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl">
        <SkeletonCard />
      </div>
    );
  }

  const canPay = order.status === "CREATED";

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-xl">Order {order.orderNumber}</CardTitle>
            <Badge variant={statusBadgeVariant(order.status)}>{order.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <ErrorBanner message={loadError} />

          <div>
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
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors ${
                          isFailurePoint
                            ? "border-danger bg-danger-light text-danger"
                            : reached
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-surface text-muted-foreground"
                        }`}
                      >
                        {isFailurePoint ? (
                          <X className="h-4 w-4" />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                      </div>
                      <span
                        className={`hidden text-[11px] font-medium sm:block ${
                          reached ? "text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    {!isLast && (
                      <div
                        className={`mx-1 h-0.5 flex-1 rounded-full transition-colors ${
                          idx < stepIndex ? "bg-primary" : "bg-border"
                        }`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <dl className="grid grid-cols-2 gap-y-2 text-sm text-foreground">
            <dt className="text-muted-foreground">Order date</dt>
            <dd>{formatDate(order.orderDate)}</dd>
            <dt className="text-muted-foreground">Quantity</dt>
            <dd>{order.quantity}</dd>
            <dt className="text-muted-foreground">Total amount</dt>
            <dd className="font-semibold">{formatVnd(order.totalAmount)}</dd>
            <dt className="text-muted-foreground">Payment status</dt>
            <dd>
              <Badge variant={statusBadgeVariant(order.paymentStatus)}>
                {order.paymentStatus || "-"}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">Payment method</dt>
            <dd>{order.paymentMethod || "-"}</dd>
            <dt className="text-muted-foreground">Shipping status</dt>
            <dd>
              <Badge variant={statusBadgeVariant(order.shippingStatus)}>
                {order.shippingStatus || "-"}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">Tracking code</dt>
            <dd>{order.trackingCode || "-"}</dd>
            <dt className="text-muted-foreground">Saga step / status</dt>
            <dd>
              {order.sagaStep || "-"} / {order.sagaStatus || "-"}
            </dd>
          </dl>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-foreground">Passengers</h2>
            <TableContainer>
              <Table>
                <TableHead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Seat</Th>
                    <Th>From &rarr; To</Th>
                    <Th>Departure</Th>
                    <Th>Price</Th>
                  </tr>
                </TableHead>
                <TableBody>
                  {order.passengers.map((p, idx) => (
                    <TableRow key={idx}>
                      <Td>{p.passengerName}</Td>
                      <Td>
                        {p.seatClass} {p.seatNumber}
                      </Td>
                      <Td>
                        {p.departureStation} &rarr; {p.arrivalStation}
                      </Td>
                      <Td>{formatDate(p.departureTime)}</Td>
                      <Td>{formatVnd(p.ticketPrice)}</Td>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </div>

          {!isTerminalOrderStatus(order.status) && (
            <p className="text-xs text-muted-foreground">
              Refreshing every {POLL_INTERVAL_MS / 1000}s while payment/order is being
              processed...
            </p>
          )}

          {canPay && (
            <form onSubmit={handlePay} className="flex flex-col gap-3 border-t border-border pt-5">
              <ErrorBanner message={payError} />
              <SuccessBanner message={payMessage} />
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <Label htmlFor="payMethod">Payment method</Label>
                  <Select
                    id="payMethod"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="CASH">Cash</option>
                    <option value="VNPAY">VNPay</option>
                    <option value="MOMO">MoMo</option>
                    <option value="CREDIT_CARD">Credit card</option>
                  </Select>
                </div>
                <Button type="submit" loading={paying}>
                  <Banknote className="h-4 w-4" />
                  {paying ? "Paying..." : "Pay now"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
