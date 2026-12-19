package com.vetautet.ddd.domain.port;

import com.vetautet.ddd.domain.model.valueobject.SeatReserveResult;
import com.vetautet.ddd.domain.model.valueobject.StockReserveResult;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Live, atomic ticket inventory (count-based stock and per-seat sets) plus per-user quotas.
 * The live counts here are the sale-time authority; the DB catches up through the saga.
 */
public interface StockReservationPort {

    StockReserveResult reserve(Long ticketItemId, Long userId, int quantity, int userLimit);

    boolean release(Long ticketItemId, Long userId, int quantity, String orderNumber);

    SeatReserveResult reserveSeats(Long ticketItemId, Long userId, int quantity, int userLimit);

    SeatReserveResult reserveSpecificSeats(Long ticketItemId, Long userId, List<String> seatNumbers, int userLimit);

    boolean releaseSeats(Long ticketItemId, Long userId, List<String> seatNumbers, String orderNumber);

    Set<String> getAvailableSeatNumbers(Long ticketItemId);

    void warmUpSeats(Long ticketItemId, List<String> availableSeatNumbers);

    boolean seatSetExists(Long ticketItemId);

    void setStock(Long ticketItemId, int stockAvailable);

    /** @return the live stock, or null when it has not been warmed up yet. */
    Integer getStock(Long ticketItemId);

    void warmUpStock(Map<Long, Integer> stockByTicketItemId);
}
