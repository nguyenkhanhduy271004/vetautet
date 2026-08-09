package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.enums.StepResult;

import java.time.LocalDateTime;
import java.util.List;

/** Reads and state transitions for saga instances. */
public interface SagaDomainService {

    /** Start a saga instance; called in the same transaction as the order write. */
    SagaInstance start(String sagaId, String orderNumber, String payload);

    SagaInstance findByOrderNumber(String orderNumber);

    /**
     * Advance the step via CAS on {@code version}.
     *
     * @return true if this call won the write; false means another message already moved the saga
     *         and this call must stop
     */
    boolean transition(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError);

    /**
     * Journal a step and, at the same time, act as the duplicate-processing guard.
     *
     * @return true if this is the first time the message is being processed
     */
    boolean recordStepOnce(String sagaId, String orderNumber, SagaStep step,
                           StepResult result, String messageId, String detail);

    /** Sagas stuck for too long, for the reconciliation job. */
    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
