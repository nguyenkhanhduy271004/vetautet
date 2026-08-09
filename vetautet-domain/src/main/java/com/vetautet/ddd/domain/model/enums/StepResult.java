package com.vetautet.ddd.domain.model.enums;

/** Outcome a saga step reports back to the orchestrator. */
public enum StepResult {

    SUCCESS,
    /** Business failure - do not retry, compensate immediately. */
    FAILED,
    COMPENSATED
}
