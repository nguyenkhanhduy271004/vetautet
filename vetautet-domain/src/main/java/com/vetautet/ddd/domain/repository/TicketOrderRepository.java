package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;

import java.util.List;

/**
 * Persistence port for ticket orders - the only aggregate stored in monthly tables.
 *
 * <p>Callers never invent the {@link PartitionKey}: it is always derived from the order number
 * or the order date.
 */
public interface TicketOrderRepository {

    int insert(PartitionKey partition, TicketOrder order);

    int insertItems(PartitionKey partition, List<TicketOrderItem> items);

    TicketOrder findByOrderNumber(PartitionKey partition, String orderNumber);

    TicketOrder findByIdempotencyKey(PartitionKey partition, Long userId, String idempotencyKey);

    List<TicketOrderItem> findItems(PartitionKey partition, String orderNumber);

    List<TicketOrder> findByUserId(PartitionKey partition, Long userId, int limit, int offset);

    /**
     * Only writes when the current status is {@code expected} - the guard against two saga
     * messages both advancing the same order.
     *
     * @return true if exactly one row was updated
     */
    boolean compareAndSetStatus(PartitionKey partition, String orderNumber,
                                OrderStatus expected, OrderStatus next);

    /** Unconditional - compensation path only. */
    boolean updateStatus(PartitionKey partition, String orderNumber, OrderStatus next);
}
