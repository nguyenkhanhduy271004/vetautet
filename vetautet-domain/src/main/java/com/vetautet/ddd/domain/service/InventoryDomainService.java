package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;

/**
 * Inventory business logic - the saga's INVENTORY step.
 *
 * <p>Note on the two-phase model: stock was already atomically decremented in Redis when the order
 * was placed (the hot path, tens of thousands of requests per second). This step is the settlement
 * phase down to MySQL - it runs asynchronously, off the hot path.
 */
public interface InventoryDomainService {

    /**
     * Commit the stock decrement to MySQL.
     *
     * <p>Writes the reservation ledger row (UNIQUE per order) and then decrements stock with a
     * conditional {@code stock_available >= quantity} UPDATE. Both run in one transaction.
     *
     * @return true if committed now, or if this order had already been committed earlier
     */
    boolean confirmStock(String orderNumber, Long ticketItemId, int quantity);

    /**
     * Return stock in MySQL - compensation for the INVENTORY step.
     *
     * <p>Stock is only added back when the ledger row actually transitions to RELEASED, so
     * repeated calls cannot inflate stock.
     *
     * @return true if released (or if the DB stock was never decremented in the first place)
     */
    boolean releaseStock(String orderNumber);

    InventoryReservation findReservation(String orderNumber);
}
