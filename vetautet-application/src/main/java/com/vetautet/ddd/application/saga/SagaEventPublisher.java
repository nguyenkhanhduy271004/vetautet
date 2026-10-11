package com.vetautet.ddd.application.saga;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetautet.ddd.infrastructure.messaging.kafka.SagaMessagePublisher;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Sends saga events straight to Kafka, and reads them back on the listener side.
 *
 * <p>Simplified on purpose: this is a direct publish, not a transactional outbox. The order/saga
 * row and this Kafka send are two separate steps, so a crash in between the two can leave an order
 * with no saga message in flight. A production system should close that gap with an outbox table;
 * this basic version accepts the small risk in exchange for far fewer moving parts.
 */
@Component
@Slf4j
public class SagaEventPublisher {

    private final SagaMessagePublisher sagaMessagePublisher;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public SagaEventPublisher(SagaMessagePublisher sagaMessagePublisher) {
        this.sagaMessagePublisher = sagaMessagePublisher;
    }

    public void publish(String topic, SagaEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            sagaMessagePublisher.publishSync(topic, event.getOrderNumber(), payload);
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
}
