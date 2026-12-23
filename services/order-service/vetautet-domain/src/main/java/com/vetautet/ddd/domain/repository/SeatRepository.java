package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.Seat;

import java.util.List;

public interface SeatRepository {

    List<Seat> findByTicketItemId(Long ticketItemId);

    List<String> findAvailableSeatNumbers(Long ticketItemId);
}
