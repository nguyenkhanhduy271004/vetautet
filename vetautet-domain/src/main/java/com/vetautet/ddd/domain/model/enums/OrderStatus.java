package com.vetautet.ddd.domain.model.enums;

/**
 * Order lifecycle, driven by the saga.
 *
 * <pre>
 * CREATED -> PAID -> INVENTORY_CONFIRMED -> SHIPPING_ARRANGED -> COMPLETED
 *    |         |             |                      |
 *    +---------+-------------+----------------------+--> CANCELLED (compensated)
 * </pre>
 */
public enum OrderStatus {

    /** Recorded, stock pre-deducted in Redis, waiting for payment. */
    CREATED(0),
    PAID(1),
    INVENTORY_CONFIRMED(2),
    SHIPPING_ARRANGED(3),
    COMPLETED(4),
    /** Compensation finished - order cancelled, stock returned. */
    CANCELLED(5),
    /** Compensation itself failed - needs manual intervention. */
    FAILED(6);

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
        return this == COMPLETED || this == CANCELLED || this == FAILED;
    }
}
