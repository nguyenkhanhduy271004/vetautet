package com.vetautet.ddd.application.messaging;

import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class OrderPaymentTimeoutListener {

    private final OrderPaymentTimeoutService orderPaymentTimeoutService;

    public OrderPaymentTimeoutListener(OrderPaymentTimeoutService orderPaymentTimeoutService) {
        this.orderPaymentTimeoutService = orderPaymentTimeoutService;
    }

    @KafkaListener(
            topics = MessageTopics.ORDER_PAYMENT_TIMEOUT,
            groupId = MessageTopics.GROUP_PAYMENT_TIMEOUT,
            containerFactory = "kafkaListenerContainerFactory")
    public void onPaymentTimeout(String orderNumber) {
        log.debug("Payment timeout event for order {}", orderNumber);
        orderPaymentTimeoutService.expire(orderNumber);
    }
}
