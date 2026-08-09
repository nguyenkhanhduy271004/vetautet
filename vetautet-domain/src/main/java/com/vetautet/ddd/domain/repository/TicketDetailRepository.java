package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.TicketDetail;

import java.util.List;
import java.util.Optional;

public interface TicketDetailRepository {

    boolean decreaseStockLevel1(Long ticketId, int quantity);
    boolean decreaseStockLevel2(Long ticketId, int quantity);
    boolean decreaseStockLevel3Cas(Long ticketId, int oldStockAvailable, int quantity);

    Optional<TicketDetail> findById(Long id);
    int getStockAvailable(Long ticketId);

    /**
     * Return stock during saga compensation. Capped at {@code stock_initial} so a duplicated
     * compensation command can never push stock above the number of tickets originally issued.
     */
    boolean increaseStock(Long ticketId, int quantity);

    /** Ticket classes currently on sale - used to warm stock into Redis before the sale opens. */
    List<TicketDetail> findSellableItems();
}
