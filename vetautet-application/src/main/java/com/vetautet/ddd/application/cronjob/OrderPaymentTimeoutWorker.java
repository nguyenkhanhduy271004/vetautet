package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.port.PendingPaymentPort;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import com.vetautet.ddd.domain.port.MessagePublisherPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@Slf4j
public class OrderPaymentTimeoutWorker {

    private final PendingPaymentPort pendingPayments;
    private final MessagePublisherPort messagePublisher;
    private final int batchSize;

    public OrderPaymentTimeoutWorker(PendingPaymentPort pendingPayments,
                                     MessagePublisherPort messagePublisher,
                                     @Value("${vetautet.order.payment-timeout-batch-size:500}") int batchSize) {
        this.pendingPayments = pendingPayments;
        this.messagePublisher = messagePublisher;
        this.batchSize = batchSize;
    }

    // ZREM only after Kafka accepts the event: a failed send leaves the order in the ZSET for the next cycle.
    @Scheduled(fixedDelayString = "${vetautet.order.payment-timeout-poll-interval-ms:1000}")
    public void pollAndDispatch() {
        List<String> expired = pendingPayments.pollExpired(System.currentTimeMillis(), batchSize);
        if (expired.isEmpty()) {
            return;
        }
        log.debug("Found {} order(s) past their payment deadline", expired.size());

        for (String orderNumber : expired) {
            try {
                messagePublisher.publish(MessageTopics.ORDER_PAYMENT_TIMEOUT, orderNumber, orderNumber);
                pendingPayments.remove(orderNumber);
            } catch (Exception e) {
                log.error("Failed to dispatch payment timeout for order {} - will retry next cycle", orderNumber, e);
            }
        }
    }
}
