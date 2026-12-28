package com.vetautet.ddd.domain.port;

import com.vetautet.ddd.domain.model.valueobject.ReservationHold;
import com.vetautet.ddd.domain.model.valueobject.SeatReserveResult;
import com.vetautet.ddd.domain.model.valueobject.StockReserveResult;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Live, atomic ticket inventory (count-based stock and per-seat sets) plus per-user quotas.
 * The live counts here are the sale-time authority; the DB catches up through the saga.
 */
public interface StockReservationPort {

    /**
     * Every successful reservation also leaves a hold under the order number, in the same atomic step.
     * confirmHold or a release removes it; one that stays behind means the server died in between.
     */
    StockReserveResult reserve(Long ticketItemId, Long userId, int quantity, int userLimit, String orderNumber);

    boolean release(Long ticketItemId, Long userId, int quantity, String orderNumber);

    SeatReserveResult reserveSeats(Long ticketItemId, Long userId, int quantity, int userLimit, String orderNumber);

    SeatReserveResult reserveSpecificSeats(Long ticketItemId, Long userId, List<String> seatNumbers, int userLimit,
                                           String orderNumber);

    boolean releaseSeats(Long ticketItemId, Long userId, List<String> seatNumbers, String orderNumber);

    /** The order is saved: from here on its expiry or cancellation gives the inventory back. */
    void confirmHold(Long ticketItemId, String orderNumber);

    List<ReservationHold> findHoldsOlderThan(Long ticketItemId, Duration age);

    Set<String> getAvailableSeatNumbers(Long ticketItemId);

    /** Loads the seats once per ticket item; a no-op when they were already loaded. */
    void warmUpSeats(Long ticketItemId, List<String> availableSeatNumbers);

    /** Stays true after the last seat is sold, unlike the seat set itself. */
    boolean seatsWarmedUp(Long ticketItemId);

    void setStock(Long ticketItemId, int stockAvailable);

    /** @return the seats left for a seat-numbered item, else the counter; null when not warmed up yet. */
    Integer getStock(Long ticketItemId);

    void warmUpStock(Map<Long, Integer> stockByTicketItemId);
}
