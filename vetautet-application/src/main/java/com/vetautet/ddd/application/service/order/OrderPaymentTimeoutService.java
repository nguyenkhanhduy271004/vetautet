package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.PendingPaymentRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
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
    private final StockRedisRepository stockRedisRepository;
    private final PendingPaymentRedisRepository pendingPaymentRedisRepository;
    private final Duration paymentTimeout;

    public OrderPaymentTimeoutService(OrderDomainService orderDomainService,
                                      StockRedisRepository stockRedisRepository,
                                      PendingPaymentRedisRepository pendingPaymentRedisRepository,
                                      @Value("${vetautet.order.payment-timeout-minutes:15}") long paymentTimeoutMinutes) {
        this.orderDomainService = orderDomainService;
        this.stockRedisRepository = stockRedisRepository;
        this.pendingPaymentRedisRepository = pendingPaymentRedisRepository;
        this.paymentTimeout = Duration.ofMinutes(paymentTimeoutMinutes);
    }

    public Duration paymentTimeout() {
        return paymentTimeout;
    }

    public LocalDateTime paymentDeadlineOf(TicketOrder order) {
        return order.getOrderDate().plus(paymentTimeout);
    }

    public void schedule(TicketOrder order) {
        pendingPaymentRedisRepository.scheduleExpiry(order.getOrderNumber(), toEpochMillis(paymentDeadlineOf(order)));
    }

    public void scheduleNow(String orderNumber) {
        pendingPaymentRedisRepository.scheduleExpiry(orderNumber, System.currentTimeMillis());
    }

    // Idempotent: duplicate timeout events find the order already EXPIRED, and the stock release is SET NX guarded.
    public void expire(String orderNumber) {
        TicketOrder order = orderDomainService.findByOrderNumber(orderNumber);
        if (order == null) {
            log.warn("Payment timeout for unknown order {} - ignored", orderNumber);
            return;
        }

        OrderStatus status = order.statusEnum();
        if (status == OrderStatus.CREATED) {
            LocalDateTime deadline = paymentDeadlineOf(order);
            if (LocalDateTime.now().isBefore(deadline)) {
                log.info("Order {} is not due until {} - rescheduled", orderNumber, deadline);
                schedule(order);
                return;
            }
            if (orderDomainService.advanceStatus(orderNumber, OrderStatus.CREATED, OrderStatus.EXPIRED)) {
                status = OrderStatus.EXPIRED;
            } else {
                status = orderDomainService.findByOrderNumber(orderNumber).statusEnum();
            }
        }

        if (status != OrderStatus.EXPIRED) {
            log.debug("Order {} is {} - nothing to expire", orderNumber, status);
            return;
        }

        stockRedisRepository.release(order.getTicketItemId(), order.getUserId(), order.getQuantity(), orderNumber);
        pendingPaymentRedisRepository.deleteContext(orderNumber);
        log.info("Order {} expired unpaid - {} ticket(s) of item {} returned",
                orderNumber, order.getQuantity(), order.getTicketItemId());
    }

    private long toEpochMillis(LocalDateTime dateTime) {
        return dateTime.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
}
