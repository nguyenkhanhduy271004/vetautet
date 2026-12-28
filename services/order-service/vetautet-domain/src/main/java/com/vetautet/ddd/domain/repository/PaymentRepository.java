package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;

import java.math.BigDecimal;

public interface PaymentRepository {

    /** Backed by UNIQUE(order_number) so it is safe under Kafka redelivery; returns 0 if it already existed. */
    int insertIfAbsent(PaymentTransaction payment);

    PaymentTransaction findByOrderNumber(String orderNumber);

    /** Guarded by the current status, so repeated calls do not stack. */
    boolean markCaptured(String orderNumber, String gatewayTxnId);

    boolean markFailed(String orderNumber, String reason);

    /** Fixes how much of a captured payment goes back. False when it is not captured or was agreed before. */
    boolean agreeRefund(String orderNumber, BigDecimal refundAmount);

    /** Without an agreed amount everything was refunded. */
    boolean markRefunded(String orderNumber);
}
