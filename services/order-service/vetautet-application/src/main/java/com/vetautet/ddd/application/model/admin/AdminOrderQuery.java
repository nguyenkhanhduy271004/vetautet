package com.vetautet.ddd.application.model.admin;

import com.vetautet.ddd.domain.model.enums.OrderStatus;

import java.time.LocalDate;

/** Null fields are not filtered on. {@code userId} widens {@code keyword}: the buyer whose username it is. */
public record AdminOrderQuery(LocalDate from, LocalDate to, OrderStatus status, boolean needsAttention,
                              String keyword, Long userId, int page, int limit) {
}
