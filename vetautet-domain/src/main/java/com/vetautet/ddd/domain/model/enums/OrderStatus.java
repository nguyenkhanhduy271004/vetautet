package com.vetautet.ddd.domain.model.enums;

public enum OrderStatus {

    CREATED(0),
    PAID(1),
    INVENTORY_CONFIRMED(2),
    SHIPPING_ARRANGED(3),
    COMPLETED(4),
    CANCELLED(5),
    FAILED(6),
    PAYMENT_PROCESSING(7),
    EXPIRED(8);

    private final int code;

    OrderStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static OrderStatus fromCode(int code) {
        for (OrderStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown order status code: " + code);
    }

    public boolean isTerminal() {
        return this == COMPLETED || this == CANCELLED || this == FAILED || this == EXPIRED;
    }
}
