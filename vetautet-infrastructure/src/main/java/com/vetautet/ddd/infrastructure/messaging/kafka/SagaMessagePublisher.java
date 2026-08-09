package com.vetautet.ddd.infrastructure.messaging.kafka;

import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;

/**
 * Publishes saga messages. Only the outbox dispatcher calls this - business code writes an outbox
 * row inside its own transaction instead, which is what rules out "row committed but message lost".
 */
@Component
@Slf4j
public class SagaMessagePublisher {

    private final KafkaTemplate<String, String> kafkaTemplate;

    public SagaMessagePublisher(KafkaTemplate<String, String> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    /**
     * Publishes and waits for the broker acknowledgement - the dispatcher must not mark a row sent
     * that the broker never accepted, or the saga stalls with no trace.
     *
     * @param key the order number, keeping one order's steps on one partition
     */
    public SendResult<String, String> publishSync(String topic, String key, String payload) {
        try {
            CompletableFuture<SendResult<String, String>> future = kafkaTemplate.send(topic, key, payload);
            SendResult<String, String> result = future.join();
            log.debug("Published to {} key={} partition={} offset={}", topic, key,
                    result.getRecordMetadata().partition(), result.getRecordMetadata().offset());
            return result;
        } catch (Exception e) {
            log.error("Failed to publish to topic {} with key {}", topic, key, e);
            throw e;
        }
    }
}
