package com.vetautet.ddd.application.outbox;

import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.messaging.SagaMessageCodec;
import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import com.vetautet.ddd.domain.repository.OutboxRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Queues saga messages in the outbox instead of sending them to Kafka directly, so a message and
 * the business row it describes commit or roll back together.
 */
@Component
@Slf4j
public class OutboxWriter {

    private final OutboxRepository outboxRepository;
    private final SagaMessageCodec sagaMessageCodec;

    public OutboxWriter(OutboxRepository outboxRepository, SagaMessageCodec sagaMessageCodec) {
        this.outboxRepository = outboxRepository;
        this.sagaMessageCodec = sagaMessageCodec;
    }

    /** {@code REQUIRED} joins the caller's transaction - that is the point. */
    @Transactional(propagation = Propagation.REQUIRED)
    public void enqueue(String topic, String aggregateType, SagaMessage message) {
        OutboxMessage outboxMessage = new OutboxMessage()
                .setMessageId(message.getMessageId())
                .setAggregateType(aggregateType)
                .setAggregateId(message.getOrderNumber())
                .setTopic(topic)
                // Keying by order number preserves per-order step ordering in Kafka.
                .setMessageKey(message.getOrderNumber());
        outboxMessage.setPayload(sagaMessageCodec.encode(message));

        outboxRepository.insert(outboxMessage);
        log.debug("Queued outbox message {} for topic {} (order {})",
                message.getMessageId(), topic, message.getOrderNumber());
    }
}
