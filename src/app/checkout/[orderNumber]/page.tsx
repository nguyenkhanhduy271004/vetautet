"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  TicketCheck,
  Truck,
  X,
} from "lucide-react";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { OrderDetail, PaymentMethod, PlaceOrderResponse } from "@/types/api";
import { formatDate, formatVnd, isTerminalOrderStatus } from "@/lib/format";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { BookingStepper } from "@/components/BookingStepper";
import { PaymentMethodSelector } from "@/components/PaymentDeliverySelector";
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

const POLL_INTERVAL_MS = 3000;

const FAILED_STATUSES = new Set(["CANCELLED", "EXPIRED", "FAILED"]);

const STEPS = [
  { key: "created", label: "Tạo đơn", icon: Check },
  { key: "payment", label: "Thanh toán", icon: CreditCard },
  { key: "inventory", label: "Giữ chỗ", icon: Package },
  { key: "shipping", label: "Phát hành vé", icon: Truck },
  { key: "completed", label: "Hoàn tất", icon: PartyPopper },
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
  const [now, setNow] = useState<number | null>(null);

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
      });
      if (!res.accepted) {
        setPayError(res.message || res.failureCode || "Thanh toán chưa được chấp nhận");
      } else {
        setPayMessage(res.message || "Đã gửi yêu cầu thanh toán");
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
              <h1 className="text-lg font-bold">Đặt vé &amp; thanh toán thành công!</h1>
              <p className="mt-0.5 text-sm opacity-90">
                Đơn hàng <strong className="font-mono">{order.orderNumber}</strong> đã hoàn tất
                xử lý. Chúc bạn có chuyến đi an toàn!
              </p>
            </div>
          </div>
          <Link
            href="/orders"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-success px-4 text-xs font-bold text-white shadow-sm hover:opacity-90"
          >
            <TicketCheck className="h-4 w-4" />
            Xem đơn hàng của tôi
          </Link>
        </div>
      ) : failed ? (
        <div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-light p-5 text-danger">
          <AlertCircle className="mt-0.5 h-6 w-6 shrink-0" />
          <div>
            <h1 className="text-lg font-bold">Đơn hàng không thành công ({order.status})</h1>
            <p className="mt-0.5 text-sm opacity-90">
              Đơn hàng <strong className="font-mono">{order.orderNumber}</strong> đã ở trạng thái{" "}
              {order.status}. Vui lòng kiểm tra lại hoặc đặt chuyến mới.
            </p>
          </div>
        </div>
      ) : canPay ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-warning/30 bg-warning-light p-5 text-warning">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <h1 className="text-lg font-bold">Chờ thanh toán đơn hàng</h1>
              <p className="mt-0.5 text-sm opacity-90">
                Vui lòng chọn phương thức và hoàn tất thanh toán để hệ thống giữ chỗ và phát hành vé
                cho đơn <strong className="font-mono">{order.orderNumber}</strong>.
              </p>
            </div>
          </div>
          {countdownLabel && (
            <div className="shrink-0 rounded-lg bg-warning/10 px-3 py-2 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                Giữ chỗ còn
              </p>
              <p className="font-mono text-xl font-bold">{countdownLabel}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info-light p-5 text-info">
          <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 animate-spin" />
          <div>
            <h1 className="text-lg font-bold">Hệ thống đang xử lý đơn hàng...</h1>
            <p className="mt-0.5 text-sm opacity-90">
              Tự động cập nhật trạng thái mỗi {POLL_INTERVAL_MS / 1000} giây cho đến khi hoàn tất.
            </p>
          </div>
        </div>
      )}

      <ErrorBanner message={loadError} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Fulfillment Saga + Passengers + Details */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* 5-step Saga Fulfillment Pipeline */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Đơn hàng <span className="font-mono">{order.orderNumber}</span>
                </CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Tiến trình xử lý đơn hàng &amp; phát hành vé
                </p>
              </div>
              <Badge variant={statusBadgeVariant(order.status)}>{order.status}</Badge>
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
                                ? "border-primary bg-primary text-primary-foreground"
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
                            "hidden text-[11px] font-semibold sm:block",
                            reached ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {step.label}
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
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>
                    Đang tự động kiểm tra trạng thái mỗi {POLL_INTERVAL_MS / 1000}s...
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Passengers Itinerary Table */}
          <Card>
            <CardHeader>
              <CardTitle>Chi tiết hành khách &amp; vé ({order.passengers.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <TableContainer className="rounded-none border-0 shadow-none">
                <Table>
                  <TableHead>
                    <tr>
                      <Th>Hành khách</Th>
                      <Th>Chỗ ngồi</Th>
                      <Th>Tuyến ga</Th>
                      <Th>Khởi hành</Th>
                      <Th>Giá vé</Th>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {order.passengers.map((p, idx) => (
                      <TableRow key={idx}>
                        <Td className="font-semibold">{p.passengerName}</Td>
                        <Td>
                          {p.seatClass} {p.seatNumber}
                        </Td>
                        <Td>
                          {p.departureStation} &rarr; {p.arrivalStation}
                        </Td>
                        <Td className="text-xs text-muted-foreground">
                          {formatDate(p.departureTime)}
                        </Td>
                        <Td className="whitespace-nowrap font-mono font-semibold">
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
              <CardTitle>Thông tin giao dịch &amp; vận chuyển</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Ngày đặt đơn</dt>
                  <dd className="font-medium text-foreground">{formatDate(order.orderDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Số lượng vé</dt>
                  <dd className="font-medium text-foreground">{order.quantity} vé</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Trạng thái thanh toán</dt>
                  <dd className="mt-0.5">
                    <Badge variant={statusBadgeVariant(order.paymentStatus)}>
                      {order.paymentStatus || "-"}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Phương thức thanh toán</dt>
                  <dd className="font-medium text-foreground">{order.paymentMethod || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Trạng thái phát hành / giao</dt>
                  <dd className="mt-0.5">
                    <Badge variant={statusBadgeVariant(order.shippingStatus)}>
                      {order.shippingStatus || "-"}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Mã vận đơn / Tracking</dt>
                  <dd className="font-mono text-xs font-semibold text-foreground">
                    {order.trackingCode || "-"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Saga step / status</dt>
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
          <Card className="lg:sticky lg:top-24 border-primary/20">
            <CardHeader className="rounded-t-xl bg-navy text-white">
              <CardTitle className="text-white">Thanh toán đơn hàng</CardTitle>
              <p className="font-mono text-xs text-white/75">{order.orderNumber}</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 p-5">
              <div className="flex items-baseline justify-between rounded-xl bg-surface-muted p-4">
                <span className="text-sm font-semibold text-muted-foreground">Tổng thanh toán</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-accent-hover">
                  {formatVnd(order.totalAmount)}
                </span>
              </div>

              {canPay ? (
                <form onSubmit={handlePay} className="flex flex-col gap-4">
                  <ErrorBanner message={payError} />
                  <SuccessBanner message={payMessage} />
                  <div>
                    <p className="mb-2 text-sm font-semibold text-foreground">
                      Chọn phương thức thanh toán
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
                    <Banknote className="h-4 w-4" />
                    {paying ? "Đang xử lý thanh toán..." : "Thanh toán ngay"}
                  </Button>
                </form>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Trạng thái đơn</span>
                    <Badge variant={statusBadgeVariant(order.status)}>{order.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Thanh toán</span>
                    <Badge variant={statusBadgeVariant(order.paymentStatus)}>
                      {order.paymentStatus || "-"}
                    </Badge>
                  </div>
                  {order.trackingCode && (
                    <div className="rounded-lg border border-border bg-surface-muted p-3 text-xs">
                      <span className="text-muted-foreground">Mã vận đơn / Tracking:</span>
                      <p className="mt-1 font-mono text-sm font-bold text-foreground">
                        {order.trackingCode}
                      </p>
                    </div>
                  )}
                  <Link
                    href="/orders"
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-foreground hover:bg-surface-hover"
                  >
                    Về danh sách đơn hàng
                  </Link>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-success" />
                <span>Giao dịch được bảo vệ &amp; đồng bộ trực tiếp</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
