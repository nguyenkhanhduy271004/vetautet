package com.vetautet.ddd.domain.model.enums;

public enum OutboxStatus {

    NEW(0),
    SENT(1),
    DEAD(2);

    private final int code;

    OutboxStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static OutboxStatus fromCode(int code) {
        for (OutboxStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown outbox status code: " + code);
    }
}
