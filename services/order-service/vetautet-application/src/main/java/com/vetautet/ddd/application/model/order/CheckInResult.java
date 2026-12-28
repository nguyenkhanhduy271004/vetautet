package com.vetautet.ddd.application.model.order;

import com.vetautet.ddd.domain.model.entity.TicketOrderItem;

import java.time.LocalDateTime;

/** @param failureCode null when the passenger may board; the other fields are filled in as far as they are known */
public record CheckInResult(String failureCode, String orderStatus, String trainName, LocalDateTime usedAt, TicketOrderItem ticket) {
}
