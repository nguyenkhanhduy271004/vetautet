package com.vetautet.ddd.domain.port;

/** Cached stock counter used by the legacy decrease-stock endpoints (level 1/3). */
public interface StockCounterPort {

    /**
     * Atomically decreases the cached stock of a ticket.
     * @return 1 if the stock was decreased, 0 if there was not enough left
     */
    int decreaseAtomically(Long ticketId, int quantity);

    /** Gives back what decreaseAtomically took when the database refused the sale. */
    void increase(Long ticketId, int quantity);
}
