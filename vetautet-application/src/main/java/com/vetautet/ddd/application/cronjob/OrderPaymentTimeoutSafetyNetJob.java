package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

// Catches unpaid orders the ZSET never got or lost (ZADD failed after commit, Redis failover) by scanning MySQL.
@Component
@Slf4j
public class OrderPaymentTimeoutSafetyNetJob {

    private static final Duration GRACE = Duration.ofMinutes(1);

    private final OrderDomainService orderDomainService;
    private final OrderPaymentTimeoutService orderPaymentTimeoutService;
    private final int batchSize;

    public OrderPaymentTimeoutSafetyNetJob(OrderDomainService orderDomainService,
                                           OrderPaymentTimeoutService orderPaymentTimeoutService,
                                           @Value("${vetautet.order.payment-timeout-batch-size:500}") int batchSize) {
        this.orderDomainService = orderDomainService;
        this.orderPaymentTimeoutService = orderPaymentTimeoutService;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${vetautet.order.payment-timeout-safety-net-interval-ms:60000}")
    public void requeueOverdueOrders() {
        LocalDateTime placedBefore = LocalDateTime.now().minus(orderPaymentTimeoutService.paymentTimeout()).minus(GRACE);
        List<TicketOrder> overdue = orderDomainService.findAwaitingPaymentPlacedBefore(placedBefore, batchSize);
        if (overdue.isEmpty()) {
            return;
        }

        for (TicketOrder order : overdue) {
            orderPaymentTimeoutService.scheduleNow(order.getOrderNumber());
        }
        log.warn("Safety net re-queued {} unpaid order(s) missing from the expiry ZSET", overdue.size());
    }
}
