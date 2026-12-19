package com.vetautet.ddd.domain.model.enums;

/** RESERVED = decremented in Redis, CONFIRMED = committed to MySQL, RELEASED = returned to both. */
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
