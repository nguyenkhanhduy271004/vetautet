package com.vetautet.ddd.domain.model.enums;

/**
 * Steps of the booking saga. Declaration order is execution order; compensation walks it backwards.
 */
public enum SagaStep {

    /** Recorded synchronously inside the booking request. */
    ORDER(0),
    PAYMENT(1),
    INVENTORY(2),
    SHIPPING(3),
    /** End marker, not an executable step. */
    DONE(4);

    private final int order;

    SagaStep(int order) {
        this.order = order;
    }

    public int order() {
        return order;
    }

    public SagaStep next() {
        return switch (this) {
            case ORDER -> PAYMENT;
            case PAYMENT -> INVENTORY;
            case INVENTORY -> SHIPPING;
            case SHIPPING, DONE -> DONE;
        };
    }

    public SagaStep previous() {
        return switch (this) {
            case DONE -> SHIPPING;
            case SHIPPING -> INVENTORY;
            case INVENTORY -> PAYMENT;
            case PAYMENT -> ORDER;
            case ORDER -> ORDER;
        };
    }

    public static SagaStep fromOrder(int order) {
        for (SagaStep step : values()) {
            if (step.order == order) {
                return step;
            }
        }
        throw new IllegalArgumentException("Unknown saga step: " + order);
    }
}
