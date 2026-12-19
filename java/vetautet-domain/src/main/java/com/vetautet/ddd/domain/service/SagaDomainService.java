package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;

import java.time.LocalDateTime;
import java.util.List;

public interface SagaDomainService {

    /** Must be called in the same transaction as the order write. */
    SagaInstance start(String orderNumber);

    SagaInstance findByOrderNumber(String orderNumber);

    boolean advance(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError);

    List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit);
}
