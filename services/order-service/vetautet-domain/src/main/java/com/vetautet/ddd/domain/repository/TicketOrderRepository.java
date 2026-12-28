package com.vetautet.ddd.domain.repository;

import java.math.BigDecimal;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;

import java.time.LocalDateTime;
import java.util.List;

public interface TicketOrderRepository {

    int insert(PartitionKey partition, TicketOrder order);

    int insertItems(PartitionKey partition, List<TicketOrderItem> items);

    TicketOrder findByOrderNumber(PartitionKey partition, String orderNumber);

    TicketOrder findByIdempotencyKey(PartitionKey partition, Long userId, String idempotencyKey);

    List<TicketOrderItem> findItems(PartitionKey partition, String orderNumber);

    List<TicketOrder> findByUserId(PartitionKey partition, Long userId, int limit, int offset);

    List<TicketOrder> findByStatusPlacedBefore(PartitionKey partition, OrderStatus status,
                                               LocalDateTime placedBefore, int limit);

    /** Only writes when the current status is {@code expected}, so two saga messages cannot both advance the order. */
    boolean compareAndSetStatus(PartitionKey partition, String orderNumber,
                                OrderStatus expected, OrderStatus next);

    /** Lets other orders book these seats again. The seat numbers stay readable on this order. */
    void releaseSeats(PartitionKey partition, String orderNumber);

    /** Locks the order until the transaction ends: everything that changes single tickets starts here. */
    TicketOrder findForUpdate(PartitionKey partition, String orderNumber);

    /** Closes one ticket of an order and frees its seat. False when it was closed or used already. */
    boolean closeItem(PartitionKey partition, TicketOrderItem item, BigDecimal refundAmount);

    /** Takes tickets off an order that keeps others. */
    boolean shrink(PartitionKey partition, String orderNumber, int quantity, BigDecimal amount);

    boolean lockForExchange(PartitionKey partition, Long itemId, String newOrderNumber);

    /** The replacing order came to nothing: its tickets can be used, returned or exchanged again. */
    void unlockExchange(PartitionKey partition, String orderNumber, String newOrderNumber);

    /** Links an unpaid order that has no other half yet. */
    boolean pair(PartitionKey partition, String orderNumber, String pairedOrder);

    boolean markUsed(PartitionKey partition, Long itemId, LocalDateTime usedAt);

    /** Unconditional - compensation path only. */
    boolean updateStatus(PartitionKey partition, String orderNumber, OrderStatus next);
}
