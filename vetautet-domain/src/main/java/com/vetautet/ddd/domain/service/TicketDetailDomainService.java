package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.TicketDetail;

import java.util.List;

public interface TicketDetailDomainService {

    TicketDetail getTicketDetailById(Long ticketId);

    boolean decreaseStockLevel1(Long ticketId, int quantity);
    boolean decreaseStockLevel2(Long ticketId, int quantity);
    boolean decreaseStockLevel3Cas(Long ticketId, int oldStockAvailable, int quantity);

    int getStockAvailable(Long ticketId);

    /** Return stock to MySQL during saga compensation. */
    boolean increaseStock(Long ticketId, int quantity);

    /** Ticket classes currently on sale - used by the cache warm-up job. */
    List<TicketDetail> findSellableItems();

}
