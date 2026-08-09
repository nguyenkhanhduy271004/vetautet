package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.SagaStepLog;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.enums.StepResult;
import com.vetautet.ddd.domain.repository.SagaRepository;
import com.vetautet.ddd.domain.service.SagaDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Slf4j
public class SagaDomainServiceImpl implements SagaDomainService {

    private final SagaRepository sagaRepository;

    public SagaDomainServiceImpl(SagaRepository sagaRepository) {
        this.sagaRepository = sagaRepository;
    }

    @Override
    public SagaInstance start(String sagaId, String orderNumber, String payload) {
        SagaInstance saga = new SagaInstance()
                .setSagaId(sagaId)
                .setOrderNumber(orderNumber)
                .setPayload(payload)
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
    public boolean transition(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError) {
        boolean won = sagaRepository.compareAndSwap(
                saga.getSagaId(),
                saga.getVersion(),
                nextStep,
                nextStatus,
                lastError);

        if (!won) {
            log.info("CAS lost for saga {} (expected version {}) - another message already advanced it",
                    saga.getSagaId(), saga.getVersion());
            return false;
        }

        // Keep the in-memory copy in sync so the next call uses the right version.
        saga.withStep(nextStep).withStatus(nextStatus).setVersion(saga.getVersion() + 1);
        saga.setLastError(lastError);
        return true;
    }

    @Override
    public boolean recordStepOnce(String sagaId, String orderNumber, SagaStep step,
                                  StepResult result, String messageId, String detail) {
        SagaStepLog stepLog = new SagaStepLog()
                .setSagaId(sagaId)
                .setOrderNumber(orderNumber)
                .setStep(step.order())
                .setResult(result.name())
                .setMessageId(messageId)
                .setDetail(detail);

        try {
            // UNIQUE(message_id) is the latch: a second delivery of the same message stops here.
            return sagaRepository.insertStepLog(stepLog) > 0;
        } catch (DuplicateKeyException e) {
            log.info("Message {} was already processed - skipping", messageId);
            return false;
        }
    }

    @Override
    public List<SagaInstance> findStale(LocalDateTime updatedBefore, int limit) {
        return sagaRepository.findStale(updatedBefore, limit);
    }
}
