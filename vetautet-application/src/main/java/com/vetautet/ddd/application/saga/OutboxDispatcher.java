package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import com.vetautet.ddd.domain.repository.OutboxRepository;
import com.vetautet.ddd.infrastructure.messaging.kafka.SagaMessagePublisher;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

// At-least-once: a crash after the broker ack but before markSent republishes the row, so consumers must stay idempotent.
@Component
@Slf4j
public class OutboxDispatcher {

    private final OutboxRepository outboxRepository;
    private final SagaMessagePublisher sagaMessagePublisher;
    private final int batchSize;
    private final int maxRetries;
    private final int retentionHours;

    public OutboxDispatcher(OutboxRepository outboxRepository,
                            SagaMessagePublisher sagaMessagePublisher,
                            @Value("${vetautet.outbox.batch-size:200}") int batchSize,
                            @Value("${vetautet.outbox.max-retries:10}") int maxRetries,
                            @Value("${vetautet.outbox.retention-hours:24}") int retentionHours) {
        this.outboxRepository = outboxRepository;
        this.sagaMessagePublisher = sagaMessagePublisher;
        this.batchSize = batchSize;
        this.maxRetries = maxRetries;
        this.retentionHours = retentionHours;
    }

    // Row locks (SKIP LOCKED) are held across the sends so a row is never marked sent unless the broker accepted it.
    @Scheduled(fixedDelayString = "${vetautet.outbox.dispatch-interval-ms:200}")
    @Transactional
    public void dispatchPendingMessages() {
        List<OutboxMessage> batch = outboxRepository.lockBatchForDispatch(batchSize);
        if (batch.isEmpty()) {
            return;
        }
        log.debug("Dispatching {} outbox message(s)", batch.size());

        for (OutboxMessage message : batch) {
            try {
                sagaMessagePublisher.publishSync(message.getTopic(), message.getMessageKey(), message.getPayload());
                outboxRepository.markSent(message.getId());
            } catch (Exception e) {
                String error = e.getClass().getSimpleName() + ": " + e.getMessage();
                if (message.getRetryCount() + 1 >= maxRetries) {
                    outboxRepository.markDead(message.getId(), error);
                    log.error("Outbox message {} for order {} exhausted its retries and was marked dead",
                            message.getMessageId(), message.getAggregateId(), e);
                } else {
                    outboxRepository.markRetry(message.getId(), error);
                    log.warn("Failed to publish outbox message {} (attempt {}) - will retry",
                            message.getMessageId(), message.getRetryCount() + 1);
                }
            }
        }
    }

    @Scheduled(cron = "${vetautet.outbox.cleanup-cron:0 */10 * * * *}")
    @Transactional
    public void purgeSentMessages() {
        int deleted = outboxRepository.deleteSentBefore(LocalDateTime.now().minusHours(retentionHours), 5_000);
        if (deleted > 0) {
            log.info("Purged {} sent outbox messages", deleted);
        }
    }
}
