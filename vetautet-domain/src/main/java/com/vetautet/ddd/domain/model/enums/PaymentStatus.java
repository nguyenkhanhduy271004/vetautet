package com.vetautet.ddd.domain.model.enums;

public enum PaymentStatus {

    PENDING(0),
    CAPTURED(1),
    FAILED(2),
    REFUNDED(3);

    private final int code;

    PaymentStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static PaymentStatus fromCode(int code) {
        for (PaymentStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown payment status code: " + code);
    }
}
