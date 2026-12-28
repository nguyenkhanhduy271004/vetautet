"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSeatSelection, type UseSeatSelectionResult } from "@/components/SeatMap";
import { apiPost, getErrorMessage } from "@/lib/api-client";
import { OrderKey } from "@/lib/order-key";
import type {
  DeliveryMethod,
  PassengerInput,
  PaymentMethod,
  PlaceOrderRequest,
  PlaceOrderResponse,
} from "@/types/api";

export interface UsePlaceOrderOptions {
  /** The ticket item being bought; null while it is unknown (nothing can be submitted). */
  ticketItemId: number | null;
  /** Upper bound for the quantity stepper (usually the live stock). */
  maxQuantity: number;
  /** The total shown for these passengers. */
  total?: (passengers: PassengerInput[]) => number;
  /** The unpaid order of the way out, when this is the way back. */
  pairedWith?: string;
  /** Where to go with the new order. */
  nextUrl?: (orderNumber: string) => string;
  /** The server refused the order, so prices and stock on screen may be out of date. */
  onRejected?: () => void;
  messages: {
    /** Shown when submitting without a ticket item. */
    missingItem: string;
    /** Shown when the seat selection is incomplete and the seat map gives no reason. */
    seatsNotReady: string;
    /** Shown when the order is rejected without a message. */
    notAccepted: string;
  };
}

export interface UsePlaceOrderResult {
  quantity: number;
  adjustQuantity: (delta: number) => void;
  passengers: PassengerInput[];
  updatePassenger: (index: number, field: keyof PassengerInput, value: string) => void;
  /** Takes over the people of the way out. */
  prefill: (passengers: PassengerInput[]) => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (method: PaymentMethod) => void;
  deliveryMethod: DeliveryMethod;
  setDeliveryMethod: (method: DeliveryMethod) => void;
  recipientName: string;
  setRecipientName: (value: string) => void;
  recipientContact: string;
  setRecipientContact: (value: string) => void;
  seatSelection: UseSeatSelectionResult;
  submitting: boolean;
  submitError: string | null;
  setSubmitError: (message: string | null) => void;
  /** Places the order and moves to checkout. */
  submit: () => Promise<void>;
}

// Only what the customer knows: the backend fills in the route, time and seat class from the ticket.
const emptyPassenger = (): PassengerInput => ({ passengerName: "", passengerId: "" });

const RECIPIENT_KEY = "vetautet.recipient";

/** Who the tickets of the last order in this tab go to; saves typing it again for the way back. */
function lastRecipient(): { name: string; contact: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(RECIPIENT_KEY) ?? "null");
  } catch {
    return null;
  }
}

function rememberRecipient(name: string, contact: string) {
  try {
    sessionStorage.setItem(RECIPIENT_KEY, JSON.stringify({ name, contact }));
  } catch {
    // Storage is off: the customer types it again.
  }
}

const checkoutUrl = (orderNumber: string) => `/checkout/${orderNumber}`;

function resize(passengers: PassengerInput[], size: number): PassengerInput[] {
  if (passengers.length === size) return passengers;
  if (passengers.length > size) return passengers.slice(0, size);
  return [...passengers, ...Array.from({ length: size - passengers.length }, emptyPassenger)];
}

/**
 * The state behind the booking page (/trips/[tripId]): quantity and passenger
 * rows kept in step, seat selection, payment/delivery choice, and the place-order call with its
 * idempotency key (see OrderKey for when it changes).
 */
export function usePlaceOrder({
  ticketItemId,
  maxQuantity,
  total,
  pairedWith,
  nextUrl = checkoutUrl,
  onRejected,
  messages,
}: UsePlaceOrderOptions): UsePlaceOrderResult {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [passengers, setPassengers] = useState<PassengerInput[]>(() => [emptyPassenger()]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VNPAY");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("E_TICKET");
  const [recipientName, setRecipientName] = useState("");
  const [recipientContact, setRecipientContact] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderKey] = useState(() => new OrderKey());

  const seatSelection = useSeatSelection(ticketItemId, quantity);

  // Stock (and so the allowed maximum) changes with the seat class: never keep more than allowed.
  useEffect(() => {
    const clamped = Math.min(Math.max(1, quantity), Math.max(1, maxQuantity));
    if (clamped === quantity) return;
    seatSelection.clampToQuantity(clamped);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clamp quantity when the max shrinks
    setQuantity(clamped);
    setPassengers((prev) => resize(prev, clamped));
  }, [maxQuantity, quantity, seatSelection]);

  const adjustQuantity = useCallback(
    (delta: number) => {
      const next = Math.min(Math.max(1, maxQuantity), Math.max(1, quantity + delta));
      seatSelection.clampToQuantity(next);
      setQuantity(next);
      setPassengers((prev) => resize(prev, next));
    },
    [maxQuantity, quantity, seatSelection],
  );

  const updatePassenger = useCallback((index: number, field: keyof PassengerInput, value: string) => {
    setPassengers((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }, []);

  const prefill = useCallback((people: PassengerInput[]) => {
    if (people.length === 0) return;
    setQuantity(people.length);
    setPassengers(people);
    const recipient = lastRecipient();
    setRecipientName(recipient?.name ?? people[0].passengerName);
    setRecipientContact(recipient?.contact ?? "");
  }, []);

  const submit = useCallback(
    async () => {
      if (ticketItemId === null) {
        setSubmitError(messages.missingItem);
        return;
      }
      if (!seatSelection.isSeatsReady) {
        setSubmitError(seatSelection.seatValidationMessage || messages.seatsNotReady);
        return;
      }
      setSubmitError(null);
      setSubmitting(true);

      try {
        const order: Omit<PlaceOrderRequest, "idempotencyKey"> = {
          ticketItemId,
          quantity,
          expectedTotal: total?.(passengers),
          pairedWith,
          paymentMethod,
          deliveryMethod,
          recipientName,
          recipientContact,
          passengers: passengers.map((p, idx) => {
            const passenger: PassengerInput = { ...p };
            if (seatSelection.effectiveAutoAssign) delete passenger.seatNumber;
            else passenger.seatNumber = seatSelection.selectedSeats[idx];
            return passenger;
          }),
        };
        const body: PlaceOrderRequest = { ...order, idempotencyKey: orderKey.keyFor(order) };
        const res = await apiPost<PlaceOrderResponse>("/orders", body);
        if (!res.accepted) {
          orderKey.rejected(res.failureCode);
          if (res.failureCode !== "DUPLICATE_IN_PROGRESS") {
            seatSelection.refreshSeats();
            onRejected?.();
          }
          setSubmitError(res.message || res.failureCode || messages.notAccepted);
          return;
        }
        rememberRecipient(recipientName, recipientContact);
        router.push(nextUrl(res.orderNumber));
      } catch (err) {
        // The order may exist and hold these very seats: refreshing would show them as taken by someone else.
        setSubmitError(getErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    },
    [
      orderKey,
      ticketItemId,
      seatSelection,
      messages,
      total,
      pairedWith,
      nextUrl,
      onRejected,
      quantity,
      paymentMethod,
      deliveryMethod,
      recipientName,
      recipientContact,
      passengers,
      router,
    ],
  );

  return {
    quantity,
    adjustQuantity,
    passengers,
    updatePassenger,
    prefill,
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
    submit,
  };
}
