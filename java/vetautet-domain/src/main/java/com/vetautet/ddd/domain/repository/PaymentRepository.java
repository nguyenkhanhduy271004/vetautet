package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;

public interface PaymentRepository {

    /** Backed by UNIQUE(order_number) so it is safe under Kafka redelivery; returns 0 if it already existed. */
    int insertIfAbsent(PaymentTransaction payment);

    PaymentTransaction findByOrderNumber(String orderNumber);

    /** Guarded by the current status, so repeated calls do not stack. */
    boolean markCaptured(String orderNumber, String gatewayTxnId);

    boolean markFailed(String orderNumber, String reason);

    boolean markRefunded(String orderNumber);
}
