package com.vetautet.ddd.infrastructure.messaging.kafka;

import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.annotation.EnableKafka;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.kafka.core.DefaultKafkaConsumerFactory;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.core.ProducerFactory;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.kafka.support.serializer.ErrorHandlingDeserializer;
import org.springframework.util.backoff.ExponentialBackOff;

import java.util.HashMap;
import java.util.Map;

/**
 * Kafka wiring for the saga. Messages travel as plain JSON strings so producer and consumer need
 * not share a class, and adding a field does not break already-deployed consumers.
 */
@Configuration
@EnableKafka
@Slf4j
public class KafkaConfig {

    @Value("${spring.kafka.bootstrap-servers:localhost:9092}")
    private String bootstrapServers;

    @Value("${vetautet.kafka.consumer-concurrency:3}")
    private int consumerConcurrency;

    @Bean
    public ProducerFactory<String, String> producerFactory() {
        Map<String, Object> props = new HashMap<>();
        props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);

        // acks=all + idempotence: slower, and the right trade for money and seat allocation.
        // A lost saga command means a customer paid and never got a ticket.
        props.put(ProducerConfig.ACKS_CONFIG, "all");
        props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
        props.put(ProducerConfig.MAX_IN_FLIGHT_REQUESTS_PER_CONNECTION, 5);
        props.put(ProducerConfig.RETRIES_CONFIG, Integer.MAX_VALUE);
        props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 120_000);

        // 5ms linger is invisible to a user and measurably cheaper on the broker at peak.
        props.put(ProducerConfig.LINGER_MS_CONFIG, 5);
        props.put(ProducerConfig.BATCH_SIZE_CONFIG, 32 * 1024);
        props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");

        return new DefaultKafkaProducerFactory<>(props);
    }

    @Bean
    public KafkaTemplate<String, String> kafkaTemplate() {
        return new KafkaTemplate<>(producerFactory());
    }

    @Bean
    public ConsumerFactory<String, String> consumerFactory() {
        Map<String, Object> props = new HashMap<>();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);

        // Keeps one malformed record from killing the container: the failure goes to the error
        // handler instead of being thrown out of the poll loop.
        props.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, ErrorHandlingDeserializer.class);
        props.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, ErrorHandlingDeserializer.class);
        props.put(ErrorHandlingDeserializer.KEY_DESERIALIZER_CLASS, StringDeserializer.class);
        props.put(ErrorHandlingDeserializer.VALUE_DESERIALIZER_CLASS, StringDeserializer.class);

        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");

        // No auto-commit: it can commit an offset for a record whose processing then fails,
        // and that message is gone for good.
        props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);

        // Each step does DB work, so a huge batch risks tripping max.poll.interval.ms and
        // triggering a needless rebalance.
        props.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 50);
        props.put(ConsumerConfig.MAX_POLL_INTERVAL_MS_CONFIG, 300_000);

        return new DefaultKafkaConsumerFactory<>(props);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, String> kafkaListenerContainerFactory(
            KafkaTemplate<String, String> kafkaTemplate) {
        ConcurrentKafkaListenerContainerFactory<String, String> factory =
                new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory());
        factory.setConcurrency(consumerConcurrency);
        factory.setCommonErrorHandler(sagaErrorHandler(kafkaTemplate));
        return factory;
    }

    /**
     * Retry with backoff, then park on the dead letter topic.
     *
     * <p>Retrying forever is worse than giving up: a deterministically failing message blocks its
     * partition and stalls every order behind it. Business failures are not retried at all - a
     * declined card is still declined on the fourth attempt - so they are reported as a failed
     * step and the saga compensates immediately.
     */
    private DefaultErrorHandler sagaErrorHandler(KafkaTemplate<String, String> kafkaTemplate) {
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
                kafkaTemplate,
                (record, exception) -> {
                    log.error("Sending message to the dead letter topic - topic={} key={}",
                            record.topic(), record.key(), exception);
                    return new TopicPartition(KafkaTopics.DEAD_LETTER, -1);
                });

        ExponentialBackOff backOff = new ExponentialBackOff(1_000L, 2.0);
        backOff.setMaxElapsedTime(30_000L);

        DefaultErrorHandler errorHandler = new DefaultErrorHandler(recoverer, backOff);
        errorHandler.addNotRetryableExceptions(
                com.vetautet.ddd.domain.exception.BusinessException.class,
                IllegalArgumentException.class);
        return errorHandler;
    }

    /**
     * Topic declarations, so a fresh environment comes up complete. Partition count is the ceiling
     * on consumer parallelism and cannot be lowered later - hence 12 rather than 1.
     *
     * <p>Set {@code vetautet.kafka.auto-create-topics=false} where the app has no admin rights.
     */
    @Configuration
    @ConditionalOnProperty(name = "vetautet.kafka.auto-create-topics", havingValue = "true", matchIfMissing = true)
    static class TopicDefinitions {

        @Value("${vetautet.kafka.partitions:12}")
        private int partitions;

        @Value("${vetautet.kafka.replicas:1}")
        private int replicas;

        @Bean
        public NewTopic paymentCommandTopic() {
            return TopicBuilder.name(KafkaTopics.COMMAND_PAYMENT)
                    .partitions(partitions).replicas(replicas).build();
        }

        @Bean
        public NewTopic inventoryCommandTopic() {
            return TopicBuilder.name(KafkaTopics.COMMAND_INVENTORY)
                    .partitions(partitions).replicas(replicas).build();
        }

        @Bean
        public NewTopic shippingCommandTopic() {
            return TopicBuilder.name(KafkaTopics.COMMAND_SHIPPING)
                    .partitions(partitions).replicas(replicas).build();
        }

        @Bean
        public NewTopic sagaReplyTopic() {
            return TopicBuilder.name(KafkaTopics.SAGA_REPLY)
                    .partitions(partitions).replicas(replicas).build();
        }

        @Bean
        public NewTopic orderEventsTopic() {
            return TopicBuilder.name(KafkaTopics.ORDER_EVENTS)
                    .partitions(partitions).replicas(replicas).build();
        }

        @Bean
        public NewTopic deadLetterTopic() {
            return TopicBuilder.name(KafkaTopics.DEAD_LETTER)
                    .partitions(1).replicas(replicas).build();
        }
    }
}
