package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.Seat;

import java.util.List;

public interface SeatRepository {

    List<Seat> findByTicketItemId(Long ticketItemId);

    /** Seats no open or paid order holds. */
    List<String> findAvailableSeatNumbers(Long ticketItemId);
}
