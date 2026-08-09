package com.vetautet.ddd.application.messaging;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * JSON codec for saga messages.
 *
 * <p>{@code FAIL_ON_UNKNOWN_PROPERTIES} is off so a rolling deploy survives: new pods publish
 * messages with fields the old pods have never seen, and with the default setting those consumers
 * would throw and fill the dead letter topic.
 */
@Component
@Slf4j
public class SagaMessageCodec {

    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public String encode(SagaMessage message) {
        try {
            return objectMapper.writeValueAsString(message);
        } catch (Exception e) {
            log.error("Could not serialise saga message {}", message.getMessageId(), e);
            throw new IllegalStateException("Could not serialise saga message " + message.getMessageId(), e);
        }
    }

    public SagaMessage decode(String payload) {
        try {
            return objectMapper.readValue(payload, SagaMessage.class);
        } catch (Exception e) {
            // Not retryable - the same bytes fail again. Let it reach the dead letter topic.
            log.error("Malformed saga message payload: {}", payload, e);
            throw new IllegalArgumentException("Malformed saga message payload", e);
        }
    }
}
