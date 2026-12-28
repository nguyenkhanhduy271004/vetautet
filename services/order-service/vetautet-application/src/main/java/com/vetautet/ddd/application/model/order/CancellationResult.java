package com.vetautet.ddd.application.model.order;

import java.math.BigDecimal;

/** What returning an order costs and gives back, or why it cannot be returned. */
public record CancellationResult(boolean accepted, String failureCode,
                                 int feePercent, BigDecimal feeAmount, BigDecimal refundAmount) {

    public static CancellationResult accepted(int feePercent, BigDecimal paid, BigDecimal refundAmount) {
        return new CancellationResult(true, null, feePercent, paid.subtract(refundAmount), refundAmount);
    }

    public static CancellationResult rejected(String failureCode) {
        return new CancellationResult(false, failureCode, 0, null, null);
    }
}
