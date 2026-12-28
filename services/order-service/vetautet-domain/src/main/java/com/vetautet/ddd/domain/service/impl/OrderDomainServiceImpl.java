package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.repository.TicketOrderRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@Slf4j
public class OrderDomainServiceImpl implements OrderDomainService {

    private final TicketOrderRepository ticketOrderRepository;
    private final PromotionRepository promotionRepository;

    public OrderDomainServiceImpl(TicketOrderRepository ticketOrderRepository, PromotionRepository promotionRepository) {
        this.ticketOrderRepository = ticketOrderRepository;
        this.promotionRepository = promotionRepository;
    }

    @Override
    @Transactional
    public TicketOrder createOrder(TicketOrder order, List<TicketOrderItem> items) {
        PartitionKey partition = PartitionKey.fromOrderNumber(order.getOrderNumber());
        ticketOrderRepository.insert(partition, order);
        if (order.getPairedOrder() != null && !ticketOrderRepository.pair(
                PartitionKey.fromOrderNumber(order.getPairedOrder()), order.getPairedOrder(), order.getOrderNumber())) {
            throw new IllegalStateException("Order " + order.getPairedOrder() + " was paid, closed or combined in the meantime");
        }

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
        // Previous month is probed to cover orders placed just before midnight on the last day.
        PartitionKey current = PartitionKey.current();
        TicketOrder order = ticketOrderRepository.findByIdempotencyKey(current, userId, idempotencyKey);
        if (order != null) {
            return order;
        }
        return ticketOrderRepository.findByIdempotencyKey(current.plusMonths(-1), userId, idempotencyKey);
    }

    @Override
    public List<TicketOrder> findRecentOrdersOfUser(Long userId, int months, int limit) {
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
    public List<TicketOrder> findAwaitingPaymentPlacedBefore(LocalDateTime placedBefore, int limit) {
        List<TicketOrder> result = new ArrayList<>(ticketOrderRepository.findByStatusPlacedBefore(
                PartitionKey.current().plusMonths(-1), OrderStatus.CREATED, placedBefore, limit));
        if (result.size() < limit) {
            result.addAll(ticketOrderRepository.findByStatusPlacedBefore(
                    PartitionKey.current(), OrderStatus.CREATED, placedBefore, limit - result.size()));
        }
        return result;
    }

    @Override
    public boolean advanceStatus(String orderNumber, OrderStatus expected, OrderStatus next) {
        boolean updated = ticketOrderRepository.compareAndSetStatus(
                PartitionKey.fromOrderNumber(orderNumber), orderNumber, expected, next);
        releaseSeatsIfClosed(orderNumber, next, updated);
        return updated;
    }

    @Override
    public boolean forceStatus(String orderNumber, OrderStatus next) {
        boolean updated = ticketOrderRepository.updateStatus(
                PartitionKey.fromOrderNumber(orderNumber), orderNumber, next);
        releaseSeatsIfClosed(orderNumber, next, updated);
        log.info("Order {} forced to {} (updated={})", orderNumber, next, updated);
        return updated;
    }

    /** Without this the UNIQUE(ticket_item_id, seat_number) row of a dead order blocks the seat for good. */
    private void releaseSeatsIfClosed(String orderNumber, OrderStatus next, boolean updated) {
        if (updated && (next == OrderStatus.EXPIRED || next == OrderStatus.CANCELLED || next == OrderStatus.FAILED)) {
            ticketOrderRepository.releaseSeats(PartitionKey.fromOrderNumber(orderNumber), orderNumber);
            promotionRepository.returnTickets(orderNumber);
            TicketOrder closed = findByOrderNumber(orderNumber);
            if (closed != null && closed.getExchangeOf() != null) {
                ticketOrderRepository.unlockExchange(
                        PartitionKey.fromOrderNumber(closed.getExchangeOf()), closed.getExchangeOf(), orderNumber);
            }
        }
    }
}
