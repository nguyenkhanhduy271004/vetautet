package com.vetautet.ddd.application.messaging;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Public fact about an order's lifecycle, published on {@code vetautet.order.events} through the
 * outbox in the same transaction as the status change. Consumers (the nestjs admin notifier) must
 * treat it as at-least-once: dedupe on {@code type + orderNumber}, which happens at most once per order.
 */
@Data
@Accessors(chain = true)
public class OrderEvent {

    public enum Type {
        ORDER_PLACED,
        ORDER_PAYMENT_SUBMITTED,
        ORDER_PAID,
        ORDER_CANCELLED,
        ORDER_EXPIRED
    }

    private String eventId;
    private Type type;
    private String orderNumber;
    private Long userId;
    private int quantity;
    /** Plain decimal string so no consumer rounds money through a float. */
    private String totalAmount;
    private String paymentMethod;
    /** Why the order ended, for ORDER_CANCELLED. */
    private String reason;
    private String occurredAt;

    public static OrderEvent of(Type type, String orderNumber, Long userId, int quantity, BigDecimal totalAmount) {
        return new OrderEvent()
                .setEventId(UUID.randomUUID().toString())
                .setType(type)
                .setOrderNumber(orderNumber)
                .setUserId(userId)
                .setQuantity(quantity)
                .setTotalAmount(totalAmount != null ? totalAmount.toPlainString() : null)
                .setOccurredAt(Instant.now().toString());
    }

    public static OrderEvent of(Type type, TicketOrder order) {
        return of(type, order.getOrderNumber(), order.getUserId(), order.getQuantity(), order.getTotalAmount());
    }

    /** Null when the saga lost its context; the caller then skips the event rather than send an empty one. */
    public static OrderEvent of(Type type, String orderNumber, OrderContext context) {
        if (context == null) {
            return null;
        }
        return of(type, orderNumber, context.getUserId(), context.getQuantity(), context.getTotalAmount())
                .setPaymentMethod(context.getPaymentMethod());
    }
}
