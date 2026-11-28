"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  Minus,
  Package,
  Plus,
  Receipt,
  Send,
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
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";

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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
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

  const effectivePrice = useMemo(() => {
    if (!ticket) return 0;
    return ticket.priceFlash > 0 ? ticket.priceFlash : ticket.priceOriginal;
  }, [ticket]);

  const adjustQuantity = (delta: number) => {
    setQuantity((q) => Math.min(maxQuantity, Math.max(1, q + delta)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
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
        passengers,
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

  if (loadError) {
    return <ErrorBanner message={loadError} />;
  }

  if (!ticket) {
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

  const isFlash = ticket.priceFlash > 0 && ticket.priceFlash !== ticket.priceOriginal;
  const stockRatio =
    ticket.stockInitial > 0
      ? Math.max(0, Math.min(1, ticket.stockAvailable / ticket.stockInitial))
      : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="lg:col-span-2">
        <Card className="lg:sticky lg:top-20">
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-xl">{ticket.name}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{ticket.description}</p>
              </div>
              <Badge variant={ticket.status !== 0 ? "success" : "neutral"}>
                {ticket.status !== 0 ? "On sale" : "Inactive"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {isFlash && (
              <Badge variant="warning" className="w-fit">
                <Zap className="h-3 w-3" />
                Flash sale price
              </Badge>
            )}

            <div>
              {isFlash ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-danger">
                    {formatVnd(ticket.priceFlash)}
                  </span>
                  <span className="text-base text-muted-foreground line-through">
                    {formatVnd(ticket.priceOriginal)}
                  </span>
                </div>
              ) : (
                <span className="text-3xl font-bold text-foreground">
                  {formatVnd(ticket.priceOriginal)}
                </span>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Package className="h-3.5 w-3.5" /> Stock available
                </span>
                <span>
                  {ticket.stockAvailable} / {ticket.stockInitial}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${stockRatio * 100}%` }}
                />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-surface-hover px-3 py-2 text-sm text-muted-foreground">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Sale window: {formatDate(ticket.saleStartTime)} &rarr;{" "}
                {formatDate(ticket.saleEndTime)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-3">
        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TicketIcon className="h-4 w-4 text-primary" />
                Buy tickets
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <ErrorBanner message={submitError} />

              <section className="flex flex-col gap-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Quantity &amp; total
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Quantity</Label>
                    <div className="flex h-10 items-center justify-between rounded-lg border border-border-strong bg-surface px-2">
                      <button
                        type="button"
                        onClick={() => adjustQuantity(-1)}
                        disabled={quantity <= 1}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="text-sm font-semibold text-foreground">
                        {quantity}
                      </span>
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
                    <Label>Total</Label>
                    <div className="flex h-10 items-center rounded-lg bg-primary-light px-3 text-sm font-semibold text-primary">
                      {formatVnd(effectivePrice * quantity)}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="paymentMethod">Payment method</Label>
                    <Select
                      id="paymentMethod"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    >
                      <option value="CASH">Cash</option>
                      <option value="VNPAY">VNPay</option>
                      <option value="MOMO">MoMo</option>
                      <option value="CREDIT_CARD">Credit card</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="deliveryMethod">Delivery method</Label>
                    <Select
                      id="deliveryMethod"
                      value={deliveryMethod}
                      onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                    >
                      <option value="E_TICKET">E-ticket</option>
                      <option value="POSTAL">Postal</option>
                    </Select>
                  </div>
                </div>
              </section>

              <section className="flex flex-col gap-4 border-t border-border pt-5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Receipt className="h-3.5 w-3.5" /> Recipient &amp; notes
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="recipientName">Recipient name</Label>
                    <Input
                      id="recipientName"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="recipientContact">Recipient contact</Label>
                    <Input
                      id="recipientContact"
                      required
                      value={recipientContact}
                      onChange={(e) => setRecipientContact(e.target.value)}
                      placeholder="Phone or email"
                    />
                  </div>
                  <div>
                    <Label htmlFor="terminalId">
                      Terminal ID{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="terminalId"
                      value={terminalId}
                      onChange={(e) => setTerminalId(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="orderNotes">
                      Notes{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="orderNotes"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                    />
                  </div>
                </div>
              </section>

              <section className="flex flex-col gap-3 border-t border-border pt-5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> Passengers ({passengers.length})
                </h3>
                {passengers.map((p, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-hover/50 p-3 sm:grid-cols-3"
                  >
                    <div className="col-span-2 text-xs font-semibold text-muted-foreground sm:col-span-3">
                      Passenger {idx + 1}
                    </div>
                    <Input
                      required
                      placeholder="Full name"
                      value={p.passengerName}
                      onChange={(e) => updatePassenger(idx, "passengerName", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      placeholder="ID number"
                      value={p.passengerId}
                      onChange={(e) => updatePassenger(idx, "passengerId", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      placeholder="Seat class"
                      value={p.seatClass}
                      onChange={(e) => updatePassenger(idx, "seatClass", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      placeholder="Departure station"
                      value={p.departureStation}
                      onChange={(e) => updatePassenger(idx, "departureStation", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      placeholder="Arrival station"
                      value={p.arrivalStation}
                      onChange={(e) => updatePassenger(idx, "arrivalStation", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      placeholder="Seat number"
                      value={p.seatNumber}
                      onChange={(e) => updatePassenger(idx, "seatNumber", e.target.value)}
                      className="h-9"
                    />
                    <Input
                      required
                      type="datetime-local"
                      value={p.departureTime}
                      onChange={(e) => updatePassenger(idx, "departureTime", e.target.value)}
                      className="col-span-2 h-9 sm:col-span-3"
                    />
                  </div>
                ))}
              </section>

              <Button
                type="submit"
                disabled={submitting || ticket.stockAvailable <= 0}
                loading={submitting}
                size="lg"
                className="mt-1 w-full"
              >
                {!submitting && <Send className="h-4 w-4" />}
                {ticket.stockAvailable <= 0
                  ? "Sold out"
                  : submitting
                    ? "Placing order..."
                    : "Place order"}
              </Button>
            </CardContent>
          </Card>
        </form>
      </div>
    </div>
  );
}
