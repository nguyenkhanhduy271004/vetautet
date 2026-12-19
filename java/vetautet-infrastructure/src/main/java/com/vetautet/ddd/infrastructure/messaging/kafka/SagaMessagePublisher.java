package com.vetautet.ddd.infrastructure.messaging.kafka;

import com.vetautet.ddd.domain.port.MessagePublisherPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;

@Component
@Slf4j
public class SagaMessagePublisher implements MessagePublisherPort {

    private final KafkaTemplate<String, String> kafkaTemplate;

    public SagaMessagePublisher(KafkaTemplate<String, String> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    @Override
    public void publish(String topic, String key, String payload) {
        publishSync(topic, key, payload);
    }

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
