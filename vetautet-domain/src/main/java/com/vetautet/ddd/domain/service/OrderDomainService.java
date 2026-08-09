package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;

import java.util.List;

/**
 * Order business logic.
 *
 * <p>Callers never pass a partition key: every method derives the month from the order number.
 */
public interface OrderDomainService {

    /** Write the order and its detail rows in one transaction. */
    TicketOrder createOrder(TicketOrder order, List<TicketOrderItem> items);

    TicketOrder findByOrderNumber(String orderNumber);

    List<TicketOrderItem> findItems(String orderNumber);

    TicketOrder findByIdempotencyKey(Long userId, String idempotencyKey);

    List<TicketOrder> findRecentOrdersOfUser(Long userId, int months, int limit);

    /** Conditional status change - see {@code TicketOrderRepository#compareAndSetStatus}. */
    boolean advanceStatus(String orderNumber, OrderStatus expected, OrderStatus next);

    /** Unconditional status change - compensation path only. */
    boolean forceStatus(String orderNumber, OrderStatus next);
}
