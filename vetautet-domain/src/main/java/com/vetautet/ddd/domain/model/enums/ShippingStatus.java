package com.vetautet.ddd.domain.model.enums;

public enum ShippingStatus {

    PENDING(0),
    ISSUED(1),
    DELIVERED(2),
    CANCELLED(3);

    private final int code;

    ShippingStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static ShippingStatus fromCode(int code) {
        for (ShippingStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown shipping status code: " + code);
    }
}
