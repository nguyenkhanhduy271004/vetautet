import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { SeatClassOption, TripSearchResult } from "@/lib/types";

/**
 * State carried from the seat screen to the passenger screen of one booking.
 * Reset whenever a different trip is opened.
 */
export interface BookingDraft {
  trip: TripSearchResult;
  seatClass: SeatClassOption;
  quantity: number;
  /** Seats picked on the map, one per passenger; empty when the system assigns seats. */
  seats: string[];
  autoAssign: boolean;
  /** The unpaid order for the way out, when this is the way back. */
  pairedWith?: string;
}

export interface Recipient {
  name: string;
  contact: string;
}

interface BookingContextValue {
  draft: BookingDraft | null;
  setDraft: (d: BookingDraft | null) => void;
  /** Who the last order went to; saves typing it again for the way back. */
  recipient: Recipient | null;
  setRecipient: (r: Recipient) => void;
  /** Bumped after an order fails because a seat was taken, so the seat map reloads. */
  seatRefreshKey: number;
  requestSeatRefresh: () => void;
}

const BookingContext = createContext<BookingContextValue | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [seatRefreshKey, setKey] = useState(0);
  const requestSeatRefresh = useCallback(() => setKey((k) => k + 1), []);
  const value = useMemo(
    () => ({ draft, setDraft, recipient, setRecipient, seatRefreshKey, requestSeatRefresh }),
    [draft, recipient, seatRefreshKey, requestSeatRefresh],
  );
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBooking(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside BookingProvider");
  return ctx;
}
