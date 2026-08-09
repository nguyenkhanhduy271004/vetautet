package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.domain.repository.TicketOrderRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@Slf4j
public class OrderDomainServiceImpl implements OrderDomainService {

    private final TicketOrderRepository ticketOrderRepository;

    public OrderDomainServiceImpl(TicketOrderRepository ticketOrderRepository) {
        this.ticketOrderRepository = ticketOrderRepository;
    }

    @Override
    @Transactional
    public TicketOrder createOrder(TicketOrder order, List<TicketOrderItem> items) {
        PartitionKey partition = PartitionKey.fromOrderNumber(order.getOrderNumber());
        ticketOrderRepository.insert(partition, order);

        if (items != null && !items.isEmpty()) {
            items.forEach(item -> item.setOrderNumber(order.getOrderNumber()));
            ticketOrderRepository.insertItems(partition, items);
        }
        log.info("Order {} written to partition {} with {} passenger row(s)",
                order.getOrderNumber(), partition, items == null ? 0 : items.size());
        return order;
    }

    @Override
    public TicketOrder findByOrderNumber(String orderNumber) {
        return ticketOrderRepository.findByOrderNumber(PartitionKey.fromOrderNumber(orderNumber), orderNumber);
    }

    @Override
    public List<TicketOrderItem> findItems(String orderNumber) {
        return ticketOrderRepository.findItems(PartitionKey.fromOrderNumber(orderNumber), orderNumber);
    }

    @Override
    public TicketOrder findByIdempotencyKey(Long userId, String idempotencyKey) {
        // A duplicate was almost certainly just created, so the current month is enough; the
        // previous month is probed only to cover the midnight-on-the-last-day edge.
        PartitionKey current = PartitionKey.current();
        TicketOrder order = ticketOrderRepository.findByIdempotencyKey(current, userId, idempotencyKey);
        if (order != null) {
            return order;
        }
        return ticketOrderRepository.findByIdempotencyKey(current.plusMonths(-1), userId, idempotencyKey);
    }

    @Override
    public List<TicketOrder> findRecentOrdersOfUser(Long userId, int months, int limit) {
        // The cost of physical monthly tables: a multi-month query walks one table at a time.
        // In exchange the hot path only ever touches a single small table.
        List<TicketOrder> result = new ArrayList<>();
        PartitionKey cursor = PartitionKey.current();

        for (int i = 0; i < Math.max(1, months) && result.size() < limit; i++) {
            List<TicketOrder> page = ticketOrderRepository.findByUserId(
                    cursor, userId, limit - result.size(), 0);
            result.addAll(page);
            cursor = cursor.plusMonths(-1);
        }
        log.debug("Found {} recent order(s) for user {} across {} month(s)", result.size(), userId, months);
        return result;
    }

    @Override
    public boolean advanceStatus(String orderNumber, OrderStatus expected, OrderStatus next) {
        return ticketOrderRepository.compareAndSetStatus(
                PartitionKey.fromOrderNumber(orderNumber), orderNumber, expected, next);
    }

    @Override
    public boolean forceStatus(String orderNumber, OrderStatus next) {
        boolean updated = ticketOrderRepository.updateStatus(
                PartitionKey.fromOrderNumber(orderNumber), orderNumber, next);
        log.info("Order {} forced to {} (updated={})", orderNumber, next, updated);
        return updated;
    }
}
