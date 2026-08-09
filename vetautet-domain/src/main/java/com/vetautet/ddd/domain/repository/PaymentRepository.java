package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;

/**
 * Persistence port for payment transactions.
 *
 * <p>Single table, not partitioned by month - only orders and order details are split that way.
 */
public interface PaymentRepository {

    /**
     * Create the transaction if the order does not have one yet. Backed by
     * UNIQUE({@code order_number}), so it is safe under Kafka redelivery.
     *
     * @return number of rows written: 0 means it already existed
     */
    int insertIfAbsent(PaymentTransaction payment);

    PaymentTransaction findByOrderNumber(String orderNumber);

    /** PENDING -> CAPTURED. Guarded by the current status, so repeated calls do not stack. */
    boolean markCaptured(String orderNumber, String gatewayTxnId);

    /** PENDING -> FAILED. */
    boolean markFailed(String orderNumber, String reason);

    /** CAPTURED -> REFUNDED, the compensating action of the PAYMENT step. */
    boolean markRefunded(String orderNumber);
}
