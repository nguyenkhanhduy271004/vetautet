package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;

/**
 * Persistence port for the stock reservation ledger.
 *
 * <p>Single table, not partitioned by month.
 */
public interface InventoryRepository {

    /**
     * Record the reservation if the order does not have one yet. UNIQUE({@code order_number})
     * guarantees each order decrements stock exactly once, however many times the message arrives.
     *
     * @return number of rows written: 0 means it already existed
     */
    int insertIfAbsent(InventoryReservation reservation);

    InventoryReservation findByOrderNumber(String orderNumber);

    /** RESERVED -> CONFIRMED. */
    boolean confirm(String orderNumber);

    /**
     * -> RELEASED. Only moves from RESERVED or CONFIRMED, so a repeated release command returns
     * {@code false} and the caller knows not to add the stock back a second time.
     */
    boolean release(String orderNumber);
}
