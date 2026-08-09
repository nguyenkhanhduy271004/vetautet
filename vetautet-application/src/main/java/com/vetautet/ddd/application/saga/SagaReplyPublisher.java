package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.outbox.OutboxWriter;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends a step worker's reply back to the orchestrator through the outbox, so a worker that dies
 * right after finishing its work still gets its reply out - otherwise the step is done and the
 * saga waits forever for a reply that was never sent.
 */
@Component
@Slf4j
public class SagaReplyPublisher {

    private final OutboxWriter outboxWriter;

    public SagaReplyPublisher(OutboxWriter outboxWriter) {
        this.outboxWriter = outboxWriter;
    }

    @Transactional
    public void publish(SagaMessage reply) {
        log.info("Step {} {} for order {} - result {}",
                reply.getStep(), reply.getAction(), reply.getOrderNumber(), reply.getResult());
        outboxWriter.enqueue(KafkaTopics.SAGA_REPLY, reply.getStep().name(), reply);
    }
}
