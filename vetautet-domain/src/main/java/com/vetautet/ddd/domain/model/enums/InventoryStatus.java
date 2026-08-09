package com.vetautet.ddd.domain.model.enums;

/**
 * Status of a stock reservation.
 *
 * <p>Stock moves in two phases: RESERVED is the atomic decrement in Redis at order time (hot
 * path), CONFIRMED is the commit to MySQL in the saga's INVENTORY step, RELEASED returns both.
 */
public enum InventoryStatus {

    RESERVED(0),
    CONFIRMED(1),
    RELEASED(2);

    private final int code;

    InventoryStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static InventoryStatus fromCode(int code) {
        for (InventoryStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown inventory status code: " + code);
    }
}
