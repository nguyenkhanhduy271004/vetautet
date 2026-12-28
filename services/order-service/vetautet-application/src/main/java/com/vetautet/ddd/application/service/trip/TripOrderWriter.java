package com.vetautet.ddd.application.service.trip;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;
import com.vetautet.ddd.domain.repository.TripAdminRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/** What a trip does to the orders on it. Separate bean so @Transactional applies. */
@Component
public class TripOrderWriter {

    private final OrderDomainService orders;
    private final PaymentDomainService payments;
    private final PaymentRefundRepository refunds;
    private final OrderTransactionalWriter orderWriter;
    private final OrderEventPublisher orderEvents;
    private final TripAdminRepository trips;

    public TripOrderWriter(OrderDomainService orders, PaymentDomainService payments, PaymentRefundRepository refunds,
                           OrderTransactionalWriter orderWriter, OrderEventPublisher orderEvents, TripAdminRepository trips) {
        this.orders = orders;
        this.payments = payments;
        this.refunds = refunds;
        this.orderWriter = orderWriter;
        this.orderEvents = orderEvents;
        this.trips = trips;
    }

    /** Everything the customer paid for the tickets still on the order, without any fee. */
    @Transactional
    public void refundInFull(TicketOrder order) {
        PaymentTransaction payment = payments.findByOrderNumber(order.getOrderNumber());
        BigDecimal refund = order.getExchangeOf() != null ? order.getTotalAmount()
                : orders.findItems(order.getOrderNumber()).stream().filter(TicketOrderItem::isActive)
                        .map(TicketOrderItem::getTicketPrice).reduce(BigDecimal.ZERO, BigDecimal::add);
        OrderContext context = new OrderContext()
                .setUserId(order.getUserId())
                .setTicketItemId(order.getTicketItemId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount())
                .setPaymentMethod(payment.getPaymentMethod());
        if (orderWriter.startReturn(order.getOrderNumber(), refund, context, OrderEvent.TRIP_CANCELLED) && order.getExchangeOf() != null) {
            refundReplacedTickets(order);
        }
    }

    /** An exchanged ticket was mostly paid for with the order it came from. */
    private void refundReplacedTickets(TicketOrder order) {
        BigDecimal paidBefore = orders.findItems(order.getExchangeOf()).stream()
                .filter(item -> order.getOrderNumber().equals(item.getExchangedTo()))
                .map(TicketOrderItem::getTicketPrice).reduce(BigDecimal.ZERO, BigDecimal::add);
        PaymentTransaction before = payments.findByOrderNumber(order.getExchangeOf());
        refunds.schedule("REPLACED-" + order.getOrderNumber(), before.getGatewayTxnId(), order.getExchangeOf(), paidBefore);
    }

    @Transactional
    public void remind(TicketOrder order) {
        if (trips.markReminded(order.getOrderNumber())) {
            orderEvents.enqueue(OrderEvent.of(OrderEvent.Type.ORDER_DEPARTING, order));
        }
    }
}
