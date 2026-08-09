package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.SagaStepLog;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;

import java.time.LocalDateTime;
import java.util.List;

/** Persistence port for saga state. */
public interface SagaRepository {

    int insert(SagaInstance saga);

    SagaInstance findByOrderNumber(String orderNumber);

    SagaInstance findBySagaId(String sagaId);

    /**
     * Advance the step via compare-and-swap on {@code version}. Exactly one of several concurrent
     * messages wins; the rest get {@code false} and stop. Cheaper than a distributed lock, with no
     * lock left dangling if a pod dies.
     */
    boolean compareAndSwap(String sagaId, int expectedVersion,
                           SagaStep nextStep, SagaStatus nextStatus, String lastError);

    /**
     * {@code message_id} is UNIQUE, so a second entry for the same message cannot get in.
     *
     * @return rows written: 0 means this message was already processed
     */
    int insertStepLog(SagaStepLog stepLog);

    boolean stepLogExists(String messageId);

    /** Sagas not yet terminal that have not moved for a while - for the stuck-order sweeper. */
    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
