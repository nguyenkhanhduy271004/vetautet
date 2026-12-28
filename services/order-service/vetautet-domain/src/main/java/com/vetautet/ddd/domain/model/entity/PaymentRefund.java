package com.vetautet.ddd.domain.model.entity;

import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;

/** One amount given back out of a payment. A payment can have several: single tickets, or both halves of a round trip. */
@Data
@Accessors(chain = true)
public class PaymentRefund {

    private String refundKey;
    private String txnRef;
    private String orderNumber;
    private BigDecimal amount;
    private boolean done;
    private boolean uncertain;
}
