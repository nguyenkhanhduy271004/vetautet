package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;

import java.math.BigDecimal;

/** Payment business logic - the saga's PAYMENT step. */
public interface PaymentDomainService {

    /**
     * Charge an order. Idempotent on two levels: the {@code payment_transaction} row is UNIQUE
     * per order number, and the gateway is called with that same order number as its idempotency
     * key.
     *
     * @return the transaction row after processing (CAPTURED or FAILED)
     */
    PaymentTransaction charge(String orderNumber, Long userId, BigDecimal amount, String paymentMethod);

    /**
     * Refund - compensation for the PAYMENT step.
     *
     * @return true if refunded (or if there was nothing to refund)
     */
    boolean refund(String orderNumber);

    PaymentTransaction findByOrderNumber(String orderNumber);
}
