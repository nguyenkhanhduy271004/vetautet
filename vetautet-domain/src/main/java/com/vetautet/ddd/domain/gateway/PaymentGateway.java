package com.vetautet.ddd.domain.gateway;

import java.math.BigDecimal;

/**
 * Outbound port to the payment provider (VNPay, Momo, a bank...). The HTTP call lives in the
 * infrastructure module, so swapping providers never touches the saga logic.
 */
public interface PaymentGateway {

    /**
     * Charge. Must be idempotent on {@code idempotencyKey} - calling again with the same key
     * returns the previous outcome instead of charging twice.
     */
    ChargeResult charge(String idempotencyKey, Long userId, BigDecimal amount, String method);

    /** Compensating action of the PAYMENT step. Must also be idempotent. */
    RefundResult refund(String gatewayTxnId, BigDecimal amount);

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
