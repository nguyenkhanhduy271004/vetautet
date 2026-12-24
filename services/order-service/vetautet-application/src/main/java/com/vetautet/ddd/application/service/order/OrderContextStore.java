package com.vetautet.ddd.application.service.order;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.port.PendingPaymentPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** Keeps what the payment saga needs to know about an order until it is paid. */
@Component
@Slf4j
public class OrderContextStore {

    public static final String DEFAULT_PAYMENT_METHOD = "VNPAY";
    public static final String DEFAULT_DELIVERY_METHOD = "E_TICKET";

    private final ObjectMapper objectMapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
    private final PendingPaymentPort pendingPayments;

    public OrderContextStore(PendingPaymentPort pendingPayments) {
        this.pendingPayments = pendingPayments;
    }

    public void save(String orderNumber, OrderContext context, Duration ttl) {
        try {
            pendingPayments.saveContext(orderNumber, objectMapper.writeValueAsString(context), ttl);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Failed to encode order context", e);
        }
    }

    public OrderContext load(TicketOrder order) {
        String json = pendingPayments.loadContext(order.getOrderNumber());
        if (json != null) {
            try {
                return objectMapper.readValue(json, OrderContext.class);
            } catch (Exception e) {
                log.warn("Unreadable payment context for order {} - rebuilding from the order row", order.getOrderNumber(), e);
            }
        } else {
            log.warn("Payment context missing for order {} - rebuilding from the order row", order.getOrderNumber());
        }
        return new OrderContext()
                .setUserId(order.getUserId())
                .setTicketItemId(order.getTicketItemId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount())
                .setPaymentMethod(DEFAULT_PAYMENT_METHOD)
                .setDeliveryMethod(DEFAULT_DELIVERY_METHOD);
    }

    /** Once the saga runs, the order neither expires nor needs its context. Never fails the payment. */
    public void discardAfterPayment(String orderNumber) {
        try {
            pendingPayments.remove(orderNumber);
            pendingPayments.deleteContext(orderNumber);
        } catch (Exception e) {
            log.warn("Order {} paid but its expiry entry could not be cleared - the timeout will no-op", orderNumber, e);
        }
    }
}
