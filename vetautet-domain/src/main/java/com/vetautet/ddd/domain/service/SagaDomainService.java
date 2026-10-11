package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;

import java.time.LocalDateTime;
import java.util.List;

/** Reads and state transitions for saga instances. */
public interface SagaDomainService {

    /** Start a saga instance; called in the same transaction as the order write. */
    SagaInstance start(String orderNumber);

    SagaInstance findByOrderNumber(String orderNumber);

    /** Move the saga to its next step/status via CAS on {@code version}. */
    boolean advance(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError);

    /** Sagas stuck for too long, for the reconciliation job. */
    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
