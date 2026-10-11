package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.infrastructure.cache.redis.PendingPaymentRedisRepository;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import com.vetautet.ddd.infrastructure.messaging.kafka.SagaMessagePublisher;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@Slf4j
public class OrderPaymentTimeoutWorker {

    private final PendingPaymentRedisRepository pendingPaymentRedisRepository;
    private final SagaMessagePublisher messagePublisher;
    private final int batchSize;

    public OrderPaymentTimeoutWorker(PendingPaymentRedisRepository pendingPaymentRedisRepository,
                                     SagaMessagePublisher messagePublisher,
                                     @Value("${vetautet.order.payment-timeout-batch-size:500}") int batchSize) {
        this.pendingPaymentRedisRepository = pendingPaymentRedisRepository;
        this.messagePublisher = messagePublisher;
        this.batchSize = batchSize;
    }

    // ZREM only after Kafka accepts the event: a failed send leaves the order in the ZSET for the next cycle.
    @Scheduled(fixedDelayString = "${vetautet.order.payment-timeout-poll-interval-ms:1000}")
    public void pollAndDispatch() {
        List<String> expired = pendingPaymentRedisRepository.pollExpired(System.currentTimeMillis(), batchSize);
        if (expired.isEmpty()) {
            return;
        }
        log.debug("Found {} order(s) past their payment deadline", expired.size());

        for (String orderNumber : expired) {
            try {
                messagePublisher.publishSync(KafkaTopics.ORDER_PAYMENT_TIMEOUT, orderNumber, orderNumber);
                pendingPaymentRedisRepository.remove(orderNumber);
            } catch (Exception e) {
                log.error("Failed to dispatch payment timeout for order {} - will retry next cycle", orderNumber, e);
            }
        }
    }
}
