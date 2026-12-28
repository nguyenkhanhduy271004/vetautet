package com.vetautet.ddd.domain.gateway;

import java.math.BigDecimal;

public interface PaymentGateway {

    /** Must be idempotent on {@code idempotencyKey} so a retry never charges twice. */
    ChargeResult charge(String idempotencyKey, Long userId, BigDecimal amount, String method);

    /**
     * Gives back all or part of a payment. A payment may be refunded several times under different keys; repeating
     * a {@code refundKey} never sends the money twice.
     */
    RefundResult refund(String gatewayTxnId, BigDecimal amount, String refundKey);

    record ChargeResult(boolean success, String gatewayTxnId, String failureReason) {

        public static ChargeResult ok(String gatewayTxnId) {
            return new ChargeResult(true, gatewayTxnId, null);
        }

        public static ChargeResult failed(String reason) {
            return new ChargeResult(false, null, reason);
        }
    }

    record RefundResult(boolean success, String failureReason) {

        public static RefundResult ok() {
            return new RefundResult(true, null);
        }

        public static RefundResult failed(String reason) {
            return new RefundResult(false, reason);
        }
    }
}
