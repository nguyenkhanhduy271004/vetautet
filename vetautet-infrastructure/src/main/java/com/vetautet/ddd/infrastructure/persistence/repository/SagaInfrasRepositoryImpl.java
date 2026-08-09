package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.SagaStepLog;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.repository.SagaRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.SagaSqlMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

@Repository
public class SagaInfrasRepositoryImpl implements SagaRepository {

    private final SagaSqlMapper sagaSqlMapper;

    public SagaInfrasRepositoryImpl(SagaSqlMapper sagaSqlMapper) {
        this.sagaSqlMapper = sagaSqlMapper;
    }

    @Override
    public int insert(SagaInstance saga) {
        return sagaSqlMapper.insert(saga);
    }

    @Override
    public SagaInstance findByOrderNumber(String orderNumber) {
        return sagaSqlMapper.findByOrderNumber(orderNumber);
    }

    @Override
    public SagaInstance findBySagaId(String sagaId) {
        return sagaSqlMapper.findBySagaId(sagaId);
    }

    @Override
    public boolean compareAndSwap(String sagaId, int expectedVersion,
                                  SagaStep nextStep, SagaStatus nextStatus, String lastError) {
        return sagaSqlMapper.compareAndSwap(
                sagaId, expectedVersion, nextStep.order(), nextStatus.code(), lastError) > 0;
    }

    @Override
    public int insertStepLog(SagaStepLog stepLog) {
        return sagaSqlMapper.insertStepLog(stepLog);
    }

    @Override
    public boolean stepLogExists(String messageId) {
        return sagaSqlMapper.countStepLogByMessageId(messageId) > 0;
    }

    @Override
    public List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit) {
        List<SagaInstance> stale = sagaSqlMapper.findStale(updatedBefore, limit);
        return stale == null ? Collections.emptyList() : stale;
    }
}
