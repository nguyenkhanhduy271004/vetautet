package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.SeatRelease;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.domain.repository.InventoryRepository;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;
import com.vetautet.ddd.domain.repository.PaymentRepository;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.repository.SeatReleaseRepository;
import com.vetautet.ddd.domain.repository.TicketDetailRepository;
import com.vetautet.ddd.domain.repository.TicketOrderRepository;
import com.vetautet.ddd.domain.service.InventoryDomainService;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Everything that happens to single tickets of an order. Each method locks the order row first, so a return, an
 * exchange and a check at the gate of the same ticket cannot overtake each other. A return of the whole order goes
 * through the saga instead (OrderTransactionalWriter), behind the same lock.
 */
@Component
@Slf4j
public class TicketChangeWriter {

    private final TicketOrderRepository orders;
    private final OrderDomainService orderDomainService;
    private final InventoryRepository inventory;
    private final InventoryDomainService inventoryDomainService;
    private final TicketDetailRepository ticketItems;
    private final PromotionRepository promotions;
    private final PaymentRepository payments;
    private final PaymentRefundRepository refunds;
    private final SeatReleaseRepository seatReleases;
    private final OrderEventPublisher orderEventPublisher;

    public TicketChangeWriter(TicketOrderRepository orders,
                              OrderDomainService orderDomainService,
                              InventoryRepository inventory,
                              InventoryDomainService inventoryDomainService,
                              TicketDetailRepository ticketItems,
                              PromotionRepository promotions,
                              PaymentRepository payments,
                              PaymentRefundRepository refunds,
                              SeatReleaseRepository seatReleases,
                              OrderEventPublisher orderEventPublisher) {
        this.orders = orders;
        this.orderDomainService = orderDomainService;
        this.inventory = inventory;
        this.inventoryDomainService = inventoryDomainService;
        this.ticketItems = ticketItems;
        this.promotions = promotions;
        this.payments = payments;
        this.refunds = refunds;
        this.seatReleases = seatReleases;
        this.orderEventPublisher = orderEventPublisher;
    }

    /** A ticket is no longer what the customer was shown; nothing was changed. */
    public static class TicketChangedException extends RuntimeException {
        public TicketChangedException(String orderNumber) {
            super("The tickets of order " + orderNumber + " changed in the meantime");
        }
    }

    /**
     * Returns some tickets of a completed order that keeps others.
     *
     * @param refunds what goes back per ticket, by item id
     * @param promotionTickets how many of them were sold at the promotion price
     */
    @Transactional
    public void returnTickets(TicketOrder order, List<TicketOrderItem> items, Map<Long, BigDecimal> refunds, int promotionTickets) {
        String orderNumber = order.getOrderNumber();
        PartitionKey partition = PartitionKey.fromOrderNumber(orderNumber);
        requireOpen(orders.findForUpdate(partition, orderNumber), orderNumber);

        BigDecimal refund = refunds.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<Long, TicketOrderItem> current = byId(orderNumber);
        for (TicketOrderItem item : items) {
            if (current.get(item.getId()).getExchangedTo() != null
                    || !orders.closeItem(partition, item, refunds.get(item.getId()))) {
                throw new TicketChangedException(orderNumber);
            }
        }
        // What stays on the order is what the railway keeps: the other tickets and the fees of these.
        if (!orders.shrink(partition, orderNumber, items.size(), refund)) {
            throw new TicketChangedException(orderNumber);
        }
        promotions.returnTickets(orderNumber, promotionTickets);
        giveBackStock(order, items);

        String key = keyOf(orderNumber, items);
        PaymentTransaction payment = payments.findByOrderNumber(orderNumber);
        this.refunds.schedule(key, payment.getGatewayTxnId(), orderNumber, refund);
        orderEventPublisher.enqueue(OrderEvent.of(OrderEvent.Type.ORDER_TICKETS_RETURNED, orderNumber,
                order.getUserId(), items.size(), refund).setReason(key));
        log.info("{} ticket(s) of order {} returned - refund {}", items.size(), orderNumber, refund);
    }

    /** Runs inside the transaction that saves the replacing order. */
    @Transactional
    public void lockForExchange(String orderNumber, List<Long> itemIds, String newOrderNumber) {
        PartitionKey partition = PartitionKey.fromOrderNumber(orderNumber);
        requireOpen(orders.findForUpdate(partition, orderNumber), orderNumber);
        for (Long itemId : itemIds) {
            if (!orders.lockForExchange(partition, itemId, newOrderNumber)) {
                throw new TicketChangedException(orderNumber);
            }
        }
    }

    /** The replacing order is complete: the tickets it replaces are closed and their seats sold again. */
    @Transactional
    public void finishExchange(String newOrderNumber) {
        TicketOrder replacing = orderDomainService.findByOrderNumber(newOrderNumber);
        if (replacing == null || replacing.getExchangeOf() == null) {
            return;
        }
        String orderNumber = replacing.getExchangeOf();
        PartitionKey partition = PartitionKey.fromOrderNumber(orderNumber);
        TicketOrder order = orders.findForUpdate(partition, orderNumber);
        List<TicketOrderItem> active = orderDomainService.findItems(orderNumber).stream().filter(TicketOrderItem::isActive).toList();
        List<TicketOrderItem> replaced = active.stream().filter(item -> newOrderNumber.equals(item.getExchangedTo())).toList();
        if (replaced.isEmpty()) {
            return;
        }
        for (TicketOrderItem item : replaced) {
            if (!orders.closeItem(partition, item, null)) {
                throw new TicketChangedException(orderNumber);
            }
        }
        if (replaced.size() < active.size()) {
            orders.shrink(partition, orderNumber, replaced.size(), BigDecimal.ZERO);
            giveBackStock(order, replaced);
        } else {
            orderDomainService.advanceStatus(orderNumber, OrderStatus.COMPLETED, OrderStatus.CANCELLED);
            payments.agreeRefund(orderNumber, BigDecimal.ZERO);
            inventoryDomainService.releaseStock(orderNumber);
            releaseSeats(order, replaced);
        }
        log.info("{} ticket(s) of order {} exchanged for order {}", replaced.size(), orderNumber, newOrderNumber);
    }

    /**
     * Before an order is closed as a whole: throws when one of its tickets was used or is being exchanged.
     *
     * @param usedToo a cancelled train takes nobody anywhere, even those who were let in already
     */
    @Transactional
    public void requireUntouched(String orderNumber, boolean usedToo) {
        for (TicketOrderItem item : orderDomainService.findItems(orderNumber)) {
            if (item.isActive() && (item.getExchangedTo() != null || (item.getUsedAt() != null && !usedToo))) {
                throw new TicketChangedException(orderNumber);
            }
        }
    }

    /** @return false when somebody already travelled on this ticket, or it is not valid (any more) */
    @Transactional
    public boolean markUsed(String orderNumber, Long itemId) {
        PartitionKey partition = PartitionKey.fromOrderNumber(orderNumber);
        TicketOrder order = orders.findForUpdate(partition, orderNumber);
        return order.statusEnum() == OrderStatus.COMPLETED && orders.markUsed(partition, itemId, LocalDateTime.now());
    }

    private void giveBackStock(TicketOrder order, List<TicketOrderItem> items) {
        if (inventory.reduce(order.getOrderNumber(), items.size())) {
            ticketItems.increaseStock(order.getTicketItemId(), items.size());
        }
        releaseSeats(order, items);
    }

    /** Redis follows once this is committed, see TicketChangeJob: nobody may book a seat MySQL still holds. */
    private void releaseSeats(TicketOrder order, List<TicketOrderItem> items) {
        seatReleases.insert(new SeatRelease()
                .setReleaseKey(keyOf(order.getOrderNumber(), items))
                .setTicketItemId(order.getTicketItemId())
                .setUserId(order.getUserId())
                .setSeatNumbers(items.stream().map(TicketOrderItem::getSeatNumber).collect(Collectors.joining(","))));
    }

    /** A ticket is closed only once, so its id names the change. */
    private static String keyOf(String orderNumber, List<TicketOrderItem> items) {
        return "TICKETS-" + orderNumber + "-"
                + items.stream().map(item -> String.valueOf(item.getId())).collect(Collectors.joining("-"));
    }

    private Map<Long, TicketOrderItem> byId(String orderNumber) {
        return orderDomainService.findItems(orderNumber).stream()
                .collect(Collectors.toMap(TicketOrderItem::getId, item -> item));
    }

    private static void requireOpen(TicketOrder order, String orderNumber) {
        if (order == null || order.statusEnum() != OrderStatus.COMPLETED) {
            throw new TicketChangedException(orderNumber);
        }
    }
}
