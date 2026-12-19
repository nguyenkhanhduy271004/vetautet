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
}

interface BookingContextValue {
  draft: BookingDraft | null;
  setDraft: (d: BookingDraft | null) => void;
  /** Bumped after an order fails because a seat was taken, so the seat map reloads. */
  seatRefreshKey: number;
  requestSeatRefresh: () => void;
}

const BookingContext = createContext<BookingContextValue | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [seatRefreshKey, setKey] = useState(0);
  const requestSeatRefresh = useCallback(() => setKey((k) => k + 1), []);
  const value = useMemo(
    () => ({ draft, setDraft, seatRefreshKey, requestSeatRefresh }),
    [draft, seatRefreshKey, requestSeatRefresh],
  );
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBooking(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside BookingProvider");
  return ctx;
}
