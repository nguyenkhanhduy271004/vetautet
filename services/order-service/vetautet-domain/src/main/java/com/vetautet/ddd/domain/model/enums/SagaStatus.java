package com.vetautet.ddd.domain.model.enums;

public enum SagaStatus {

    RUNNING(0),
    COMPLETED(1),
    COMPENSATING(2),
    COMPENSATED(3),
    FAILED(4);

    private final int code;

    SagaStatus(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public static SagaStatus fromCode(int code) {
        for (SagaStatus status : values()) {
            if (status.code == code) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unknown saga status code: " + code);
    }

    public boolean isTerminal() {
        return this == COMPLETED || this == COMPENSATED || this == FAILED;
    }
}
