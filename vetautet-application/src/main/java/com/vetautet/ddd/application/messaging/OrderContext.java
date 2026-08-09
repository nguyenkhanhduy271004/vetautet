package com.vetautet.ddd.application.messaging;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;

/**
 * Everything the later saga steps need, carried in the message.
 *
 * <p>Self-contained rather than "just the order number, look the rest up" - otherwise every step
 * re-reads the order before it can do anything, which is a database round trip per step per order
 * at peak, for data that never changes after the order is written.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class OrderContext {

    private Long userId;
    private Long ticketItemId;
    private int quantity;
    private BigDecimal totalAmount;

    private String paymentMethod;

    /** E_TICKET, PICKUP, COURIER. */
    private String deliveryMethod;
    private String recipientName;
    private String recipientContact;
}
