package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;

import java.time.LocalDateTime;
import java.util.List;

/** Persistence port for saga state. */
public interface SagaRepository {

    int insert(SagaInstance saga);

    SagaInstance findByOrderNumber(String orderNumber);

    /**
     * Advance the step via compare-and-swap on {@code version}. Exactly one of several concurrent
     * messages wins; the rest get {@code false} and stop.
     */
    boolean compareAndSwap(String sagaId, int expectedVersion,
                           SagaStep nextStep, SagaStatus nextStatus, String lastError);

    /** Sagas not yet terminal that have not moved for a while - for the stuck-order sweeper. */
    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
