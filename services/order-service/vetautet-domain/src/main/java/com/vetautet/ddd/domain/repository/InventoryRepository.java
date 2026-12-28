package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;

public interface InventoryRepository {

    /** UNIQUE(order_number) makes each order decrement stock exactly once; returns 0 if it already existed. */
    int insertIfAbsent(InventoryReservation reservation);

    InventoryReservation findByOrderNumber(String orderNumber);

    boolean confirm(String orderNumber);

    /** Takes some of a confirmed order's tickets out of its reservation; the order keeps the others. */
    boolean reduce(String orderNumber, int quantity);

    /** Only moves from RESERVED/CONFIRMED, so a repeated release returns false and must not re-add stock. */
    boolean release(String orderNumber);
}
