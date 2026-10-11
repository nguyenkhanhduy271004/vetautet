package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.enums.PaymentStatus;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * PAYMENT step worker: charges the customer when run forward, refunds them when told to
 * compensate. Talks to nothing but the orchestrator, over Kafka, via replies.
 */
@Component
@Slf4j
public class PaymentStepListener {

    private final SagaEventPublisher sagaEventPublisher;
    private final PaymentDomainService paymentDomainService;

    public PaymentStepListener(SagaEventPublisher sagaEventPublisher,
                               PaymentDomainService paymentDomainService) {
        this.sagaEventPublisher = sagaEventPublisher;
        this.paymentDomainService = paymentDomainService;
    }

        @KafkaListener(
                topics = KafkaTopics.COMMAND_PAYMENT,
                groupId = KafkaTopics.GROUP_PAYMENT,
                containerFactory = "kafkaListenerContainerFactory")
        public void onCommand(String payload) {
            SagaEvent command = sagaEventPublisher.decode(payload);
            log.debug("PAYMENT command for order {} - compensate={}", command.getOrderNumber(), command.isCompensate());

            if (command.isCompensate()) {
                compensate(command);
            } else {
                execute(command);
            }
        }

    private void execute(SagaEvent command) {
        OrderContext context = command.getContext();
        try {
            PaymentTransaction payment = paymentDomainService.charge(
                    command.getOrderNumber(), context.getUserId(), context.getTotalAmount(), context.getPaymentMethod());

            boolean captured = payment != null && payment.statusEnum() == PaymentStatus.CAPTURED;
            if (captured) {
                sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(true, null));
            } else {
                String reason = payment == null ? "NO_TRANSACTION" : payment.getFailureReason();
                log.warn("PAYMENT step failed for order {} - {}", command.getOrderNumber(), reason);
                sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(false, reason));
            }

        } catch (BusinessException e) {
            log.warn("PAYMENT step rejected for order {} - {}", command.getOrderNumber(), e.getMessage());
            sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(false, e.getMessage()));
        }
    }

    /**
     * A failure here is not reported as a failed step: there is no compensating the compensation.
     * Throwing lets Kafka retry, with the saga left COMPENSATING so the reconciliation job can
     * surface it.
     */
    private void compensate(SagaEvent command) {
        boolean refunded = paymentDomainService.refund(command.getOrderNumber());

        if (!refunded) {
            log.error("Refund failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException("Refund failed for order " + command.getOrderNumber());
        }
        sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(true, null));
    }
}
