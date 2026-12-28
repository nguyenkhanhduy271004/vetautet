package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.service.payment.OnlinePaymentService;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.port.PendingPaymentPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;

@Service
@Slf4j
public class OrderPaymentTimeoutService {

    private final OrderDomainService orderDomainService;
    private final StockReleaseCoordinator stockReleaseCoordinator;
    private final PendingPaymentPort pendingPayments;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final OnlinePaymentService onlinePaymentService;
    private final Duration paymentTimeout;

    public OrderPaymentTimeoutService(OrderDomainService orderDomainService,
                                      StockReleaseCoordinator stockReleaseCoordinator,
                                      PendingPaymentPort pendingPayments,
                                      OrderTransactionalWriter orderTransactionalWriter,
                                      OnlinePaymentService onlinePaymentService,
                                      @Value("${vetautet.order.payment-timeout-minutes:15}") long paymentTimeoutMinutes) {
        this.orderDomainService = orderDomainService;
        this.stockReleaseCoordinator = stockReleaseCoordinator;
        this.pendingPayments = pendingPayments;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.onlinePaymentService = onlinePaymentService;
        this.paymentTimeout = Duration.ofMinutes(paymentTimeoutMinutes);
    }

    public Duration paymentTimeout() {
        return paymentTimeout;
    }

    public LocalDateTime paymentDeadlineOf(TicketOrder order) {
        return order.getOrderDate().plus(paymentTimeout);
    }

    public void schedule(TicketOrder order) {
        pendingPayments.scheduleExpiry(order.getOrderNumber(), toEpochMillis(paymentDeadlineOf(order)));
    }

    public void scheduleNow(String orderNumber) {
        pendingPayments.scheduleExpiry(orderNumber, System.currentTimeMillis());
    }

    // Idempotent: duplicate timeout events find the order already EXPIRED, and the stock release is SET NX guarded.
    public void expire(String orderNumber) {
        expire(orderNumber, false);
    }

    /** Closes an unpaid order before its time: its train does not run. */
    public void expireNow(String orderNumber) {
        expire(orderNumber, true);
    }

    private void expire(String orderNumber, boolean early) {
        TicketOrder order = orderDomainService.findByOrderNumber(orderNumber);
        if (order == null) {
            log.warn("Payment timeout for unknown order {} - ignored", orderNumber);
            return;
        }

        OrderStatus status = order.statusEnum();
        if (status == OrderStatus.CREATED) {
            LocalDateTime deadline = paymentDeadlineOf(order);
            if (!early && LocalDateTime.now().isBefore(deadline)) {
                log.info("Order {} is not due until {} - rescheduled", orderNumber, deadline);
                schedule(order);
                return;
            }
            if (onlinePaymentService.wasPaidMeanwhile(orderNumber)) {
                return;
            }
            if (orderTransactionalWriter.expireUnpaid(order)) {
                status = OrderStatus.EXPIRED;
            } else {
                status = orderDomainService.findByOrderNumber(orderNumber).statusEnum();
            }
        }

        if (status != OrderStatus.EXPIRED) {
            log.debug("Order {} is {} - nothing to expire", orderNumber, status);
            return;
        }

        stockReleaseCoordinator.release(order.getTicketItemId(), order.getUserId(), order.getQuantity(), orderNumber);
        pendingPayments.deleteContext(orderNumber);
        log.info("Order {} expired unpaid - {} ticket(s) of item {} returned",
                orderNumber, order.getQuantity(), order.getTicketItemId());
    }

    private long toEpochMillis(LocalDateTime dateTime) {
        return dateTime.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
}
