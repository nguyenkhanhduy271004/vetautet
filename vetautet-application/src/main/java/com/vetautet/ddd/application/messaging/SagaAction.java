package com.vetautet.ddd.application.messaging;

/** Direction a saga message travels in. */
public enum SagaAction {

    /** Run the step forward. */
    EXECUTE,
    /** Undo the step - the saga is running backwards. */
    COMPENSATE
}
