package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.outbox.OutboxWriter;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.service.SagaDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Advances the saga and queues the next command atomically.
 *
 * <p>They must not drift apart: advancing without queueing leaves the order stopped at a step
 * nobody is working on; queueing without advancing produces a reply for a step the saga is not on.
 * The CAS runs first, so a duplicate reply that loses it writes no outbox row.
 */
@Component
@Slf4j
public class SagaTransitionWriter {

    private final SagaDomainService sagaDomainService;
    private final OutboxWriter outboxWriter;

    public SagaTransitionWriter(SagaDomainService sagaDomainService, OutboxWriter outboxWriter) {
        this.sagaDomainService = sagaDomainService;
        this.outboxWriter = outboxWriter;
    }

    /** @return true if this call won the CAS and the command was queued */
    @Transactional
    public boolean transitionAndEnqueue(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus,
                                        String lastError, String topic, SagaMessage command) {
        if (!sagaDomainService.transition(saga, nextStep, nextStatus, lastError)) {
            log.info("Skipping command to {} for order {} - lost the saga CAS",
                    topic, saga.getOrderNumber());
            return false;
        }
        outboxWriter.enqueue(topic, "SAGA", command);
        return true;
    }

    /** Terminal transition with nothing left to send. */
    @Transactional
    public boolean transitionOnly(SagaInstance saga, SagaStep nextStep, SagaStatus nextStatus, String lastError) {
        return sagaDomainService.transition(saga, nextStep, nextStatus, lastError);
    }
}
