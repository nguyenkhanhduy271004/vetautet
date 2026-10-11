package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;

import java.time.LocalDateTime;
import java.util.List;

public interface SagaRepository {

    int insert(SagaInstance saga);

    SagaInstance findByOrderNumber(String orderNumber);

    /** CAS on {@code version}: exactly one of several concurrent messages wins. */
    boolean compareAndSwap(String sagaId, int expectedVersion,
                           SagaStep nextStep, SagaStatus nextStatus, String lastError);

    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
