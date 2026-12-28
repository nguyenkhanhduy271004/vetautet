package com.vetautet.ddd.infrastructure.persistence.repository;

import java.math.BigDecimal;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.domain.repository.TicketOrderRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TicketOrderSqlMapper;
import com.vetautet.ddd.infrastructure.persistence.partition.TableNames;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

@Repository
@Slf4j
public class TicketOrderInfrasRepositoryImpl implements TicketOrderRepository {

    private final TicketOrderSqlMapper ticketOrderSqlMapper;

    public TicketOrderInfrasRepositoryImpl(TicketOrderSqlMapper ticketOrderSqlMapper) {
        this.ticketOrderSqlMapper = ticketOrderSqlMapper;
    }

    private String orderTable(PartitionKey partition) {
        return partition.table(TableNames.TICKET_ORDER);
    }

    private String itemTable(PartitionKey partition) {
        return partition.table(TableNames.TICKET_ORDER_DETAILS);
    }

    @Override
    public int insert(PartitionKey partition, TicketOrder order) {
        return ticketOrderSqlMapper.insert(orderTable(partition), order);
    }

    @Override
    public int insertItems(PartitionKey partition, List<TicketOrderItem> items) {
        if (items == null || items.isEmpty()) {
            return 0;
        }
        // Always in seat order, so two orders wanting the same seats cannot deadlock.
        List<TicketOrderItem> seated = items.stream()
                .filter(item -> item.getSeatNumber() != null)
                .sorted(Comparator.comparing(TicketOrderItem::getSeatNumber))
                .toList();
        if (!seated.isEmpty()) {
            ticketOrderSqlMapper.holdSeats(seated);
        }
        return ticketOrderSqlMapper.insertItems(itemTable(partition), items);
    }

    @Override
    public TicketOrder findByOrderNumber(PartitionKey partition, String orderNumber) {
        return ticketOrderSqlMapper.findByOrderNumber(orderTable(partition), orderNumber);
    }

    @Override
    public TicketOrder findByIdempotencyKey(PartitionKey partition, Long userId, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        return ticketOrderSqlMapper.findByIdempotencyKey(orderTable(partition), userId, idempotencyKey);
    }

    @Override
    public List<TicketOrderItem> findItems(PartitionKey partition, String orderNumber) {
        List<TicketOrderItem> items = ticketOrderSqlMapper.findItems(itemTable(partition), orderNumber);
        return items == null ? Collections.emptyList() : items;
    }

    @Override
    public List<TicketOrder> findByUserId(PartitionKey partition, Long userId, int limit, int offset) {
        List<TicketOrder> orders = ticketOrderSqlMapper.findByUserId(
                orderTable(partition), userId, limit, offset);
        return orders == null ? Collections.emptyList() : orders;
    }

    @Override
    public List<TicketOrder> findByStatusPlacedBefore(PartitionKey partition, OrderStatus status,
                                                      LocalDateTime placedBefore, int limit) {
        List<TicketOrder> orders = ticketOrderSqlMapper.findByStatusPlacedBefore(
                orderTable(partition), status.code(), placedBefore, limit);
        return orders == null ? Collections.emptyList() : orders;
    }

    @Override
    public boolean compareAndSetStatus(PartitionKey partition, String orderNumber,
                                       OrderStatus expected, OrderStatus next) {
        int updated = ticketOrderSqlMapper.compareAndSetStatus(
                orderTable(partition), orderNumber, expected.code(), next.code());
        if (updated == 0) {
            log.info("Status CAS lost for order {} ({} -> {}) - no longer in the expected state",
                    orderNumber, expected, next);
        }
        return updated > 0;
    }

    @Override
    public void releaseSeats(PartitionKey partition, String orderNumber) {
        ticketOrderSqlMapper.releaseSeats(itemTable(partition), orderNumber);
        ticketOrderSqlMapper.deleteSeatHolds(orderNumber);
    }

    @Override
    public TicketOrder findForUpdate(PartitionKey partition, String orderNumber) {
        return ticketOrderSqlMapper.findForUpdate(orderTable(partition), orderNumber);
    }

    @Override
    public boolean closeItem(PartitionKey partition, TicketOrderItem item, BigDecimal refundAmount) {
        if (ticketOrderSqlMapper.closeItem(itemTable(partition), item.getId(), refundAmount, LocalDateTime.now()) == 0) {
            return false;
        }
        ticketOrderSqlMapper.deleteSeatHold(item);
        return true;
    }

    @Override
    public boolean shrink(PartitionKey partition, String orderNumber, int quantity, BigDecimal amount) {
        return ticketOrderSqlMapper.shrink(orderTable(partition), orderNumber, quantity, amount) > 0;
    }

    @Override
    public boolean lockForExchange(PartitionKey partition, Long itemId, String newOrderNumber) {
        return ticketOrderSqlMapper.lockForExchange(itemTable(partition), itemId, newOrderNumber) > 0;
    }

    @Override
    public void unlockExchange(PartitionKey partition, String orderNumber, String newOrderNumber) {
        ticketOrderSqlMapper.unlockExchange(itemTable(partition), orderNumber, newOrderNumber);
    }

    @Override
    public boolean pair(PartitionKey partition, String orderNumber, String pairedOrder) {
        return ticketOrderSqlMapper.pair(orderTable(partition), orderNumber, pairedOrder, OrderStatus.CREATED.code()) > 0;
    }

    @Override
    public boolean markUsed(PartitionKey partition, Long itemId, LocalDateTime usedAt) {
        return ticketOrderSqlMapper.markUsed(itemTable(partition), itemId, usedAt) > 0;
    }

    @Override
    public boolean updateStatus(PartitionKey partition, String orderNumber, OrderStatus next) {
        return ticketOrderSqlMapper.updateStatus(orderTable(partition), orderNumber, next.code()) > 0;
    }
}
