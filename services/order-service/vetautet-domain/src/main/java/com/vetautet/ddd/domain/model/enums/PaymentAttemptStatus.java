package com.vetautet.ddd.domain.model.enums;

public enum PaymentAttemptStatus {
    PENDING,
    PAID,
    FAILED,
    /** Money arrived but the order could no longer take it (hold expired, or paid another way). */
    REFUND_DUE,
    REFUNDED
}
