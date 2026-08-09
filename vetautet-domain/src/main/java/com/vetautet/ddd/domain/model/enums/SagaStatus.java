package com.vetautet.ddd.domain.model.enums;

/** Overall status of a saga instance. */
public enum SagaStatus {

    RUNNING(0),
    COMPLETED(1),
    /** A step failed; running backwards to compensate. */
    COMPENSATING(2),
    COMPENSATED(3),
    /** Compensation also failed - needs manual intervention. */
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
