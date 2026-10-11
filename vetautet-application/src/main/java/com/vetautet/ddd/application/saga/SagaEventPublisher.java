package com.vetautet.ddd.application.saga;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import com.vetautet.ddd.domain.repository.OutboxRepository;
import com.vetautet.ddd.infrastructure.messaging.kafka.SagaMessagePublisher;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Component
@Slf4j
public class SagaEventPublisher {

    private final SagaMessagePublisher sagaMessagePublisher;
    private final OutboxRepository outboxRepository;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public SagaEventPublisher(SagaMessagePublisher sagaMessagePublisher, OutboxRepository outboxRepository) {
        this.sagaMessagePublisher = sagaMessagePublisher;
        this.outboxRepository = outboxRepository;
    }

    // MANDATORY: the outbox row is only useful if it commits or rolls back with the caller's DB write.
    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueue(String topic, SagaEvent event) {
        OutboxMessage message = new OutboxMessage()
                .setMessageId(UUID.randomUUID().toString())
                .setAggregateType("SAGA")
                .setAggregateId(event.getOrderNumber())
                .setTopic(topic)
                .setMessageKey(event.getOrderNumber())
                .setPayload(encode(event));
        outboxRepository.insert(message);
        log.debug("Queued {} for order {} on {}", event.getStep(), event.getOrderNumber(), topic);
    }

    public void publish(String topic, SagaEvent event) {
        try {
            sagaMessagePublisher.publishSync(topic, event.getOrderNumber(), encode(event));
        } catch (Exception e) {
            log.error("Failed to publish saga event for order {} to {}", event.getOrderNumber(), topic, e);
            throw new IllegalStateException("Failed to publish saga event", e);
        }
    }

    public SagaEvent decode(String payload) {
        try {
            return objectMapper.readValue(payload, SagaEvent.class);
        } catch (Exception e) {
            throw new IllegalArgumentException("Malformed saga event payload: " + payload, e);
        }
    }

    private String encode(SagaEvent event) {
        try {
            return objectMapper.writeValueAsString(event);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to encode saga event for order " + event.getOrderNumber(), e);
        }
    }
}
