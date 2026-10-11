package com.vetautet.ddd.application.messaging;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;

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

    private String deliveryMethod;
    private String recipientName;
    private String recipientContact;
}
