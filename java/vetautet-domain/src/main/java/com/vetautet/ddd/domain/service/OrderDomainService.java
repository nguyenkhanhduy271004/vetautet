package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;

import java.time.LocalDateTime;
import java.util.List;

public interface OrderDomainService {

    TicketOrder createOrder(TicketOrder order, List<TicketOrderItem> items);

    TicketOrder findByOrderNumber(String orderNumber);

    List<TicketOrderItem> findItems(String orderNumber);

    TicketOrder findByIdempotencyKey(Long userId, String idempotencyKey);

    List<TicketOrder> findRecentOrdersOfUser(Long userId, int months, int limit);

    List<TicketOrder> findAwaitingPaymentPlacedBefore(LocalDateTime placedBefore, int limit);

    boolean advanceStatus(String orderNumber, OrderStatus expected, OrderStatus next);

    boolean forceStatus(String orderNumber, OrderStatus next);
}
