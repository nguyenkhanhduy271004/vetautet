"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSeatSelection, type UseSeatSelectionResult } from "@/components/SeatMap";
import { apiPost, getErrorMessage } from "@/lib/api-client";
import { generateUuid } from "@/lib/uuid";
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
  /**
   * Blank passenger row for this form (trip bookings need fewer fields than plain tickets).
   * Must be stable across renders - pass a module-level function.
   */
  emptyPassenger: () => PassengerInput;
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
  /** Places the order and moves to checkout; extra fields go straight into the request. */
  submit: (extra?: Pick<PlaceOrderRequest, "terminalId" | "orderNotes">) => Promise<void>;
}

function resize(passengers: PassengerInput[], size: number, empty: () => PassengerInput): PassengerInput[] {
  if (passengers.length === size) return passengers;
  if (passengers.length > size) return passengers.slice(0, size);
  return [...passengers, ...Array.from({ length: size - passengers.length }, empty)];
}

/**
 * Everything both booking pages (/trips/[tripId] and /tickets/[id]) share: quantity and passenger
 * rows kept in step, seat selection, payment/delivery choice, and the place-order call with its
 * idempotency key (kept across double-clicks, rotated after a failed attempt).
 */
export function usePlaceOrder({
  ticketItemId,
  maxQuantity,
  emptyPassenger,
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
  const idempotencyKeyRef = useRef<string>("");

  const seatSelection = useSeatSelection(ticketItemId, quantity);

  // Stock (and so the allowed maximum) changes with the seat class: never keep more than allowed.
  useEffect(() => {
    const clamped = Math.min(Math.max(1, quantity), Math.max(1, maxQuantity));
    if (clamped === quantity) return;
    seatSelection.clampToQuantity(clamped);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clamp quantity when the max shrinks
    setQuantity(clamped);
    setPassengers((prev) => resize(prev, clamped, emptyPassenger));
  }, [maxQuantity, quantity, seatSelection, emptyPassenger]);

  const adjustQuantity = useCallback(
    (delta: number) => {
      const next = Math.min(Math.max(1, maxQuantity), Math.max(1, quantity + delta));
      seatSelection.clampToQuantity(next);
      setQuantity(next);
      setPassengers((prev) => resize(prev, next, emptyPassenger));
    },
    [maxQuantity, quantity, seatSelection, emptyPassenger],
  );

  const updatePassenger = useCallback((index: number, field: keyof PassengerInput, value: string) => {
    setPassengers((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }, []);

  const submit = useCallback(
    async (extra: Pick<PlaceOrderRequest, "terminalId" | "orderNotes"> = {}) => {
      if (ticketItemId === null) {
        setSubmitError(messages.missingItem);
        return;
      }
      if (!seatSelection.isSeatsReady) {
        setSubmitError(seatSelection.seatValidationMessage || messages.seatsNotReady);
        return;
      }
      if (!idempotencyKeyRef.current) idempotencyKeyRef.current = generateUuid();
      setSubmitError(null);
      setSubmitting(true);

      const failed = (message: string) => {
        // A new attempt is a new order: never reuse the key of one the server already rejected.
        idempotencyKeyRef.current = generateUuid();
        seatSelection.refreshSeats();
        setSubmitError(message);
      };

      try {
        const body: PlaceOrderRequest = {
          ticketItemId,
          quantity,
          idempotencyKey: idempotencyKeyRef.current,
          paymentMethod,
          deliveryMethod,
          recipientName,
          recipientContact,
          terminalId: extra.terminalId || undefined,
          orderNotes: extra.orderNotes || undefined,
          passengers: passengers.map((p, idx) => {
            const passenger: PassengerInput = { ...p };
            if (seatSelection.effectiveAutoAssign) delete passenger.seatNumber;
            else passenger.seatNumber = seatSelection.selectedSeats[idx];
            return passenger;
          }),
        };
        const res = await apiPost<PlaceOrderResponse>("/orders", body);
        if (!res.accepted) {
          failed(res.message || res.failureCode || messages.notAccepted);
          return;
        }
        router.push(`/checkout/${res.orderNumber}`);
      } catch (err) {
        failed(getErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    },
    [
      ticketItemId,
      seatSelection,
      messages,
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
