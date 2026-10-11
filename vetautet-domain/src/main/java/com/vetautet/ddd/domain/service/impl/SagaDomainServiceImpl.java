package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.repository.SagaRepository;
import com.vetautet.ddd.domain.service.SagaDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Slf4j
public class SagaDomainServiceImpl implements SagaDomainService {

    private final SagaRepository sagaRepository;

    public SagaDomainServiceImpl(SagaRepository sagaRepository) {
        this.sagaRepository = sagaRepository;
    }

    @Override
    public SagaInstance start(String orderNumber) {
        SagaInstance saga = new SagaInstance()
                .setSagaId(UUID.randomUUID().toString())
                .setOrderNumber(orderNumber)
                .withStep(SagaStep.ORDER)
                .withStatus(SagaStatus.RUNNING);
        saga.setVersion(0);

        sagaRepository.insert(saga);
        return saga;
    }

    @Override
    public SagaInstance findByOrderNumber(String orderNumber) {
        return sagaRepository.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean advance(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError) {
        boolean won = sagaRepository.compareAndSwap(
                saga.getSagaId(), saga.getVersion(), nextStep, nextStatus, lastError);

        if (!won) {
            log.info("CAS lost for order {} (expected version {}) - another message already advanced it",
                    saga.getOrderNumber(), saga.getVersion());
            return false;
        }

        // Keep the in-memory copy in sync in case the caller advances it again right after.
        saga.withStep(nextStep).withStatus(nextStatus).setVersion(saga.getVersion() + 1);
        saga.setLastError(lastError);
        return true;
    }

    @Override
    public List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit) {
        return sagaRepository.findStale(updatedBefore, limit);
    }
}
