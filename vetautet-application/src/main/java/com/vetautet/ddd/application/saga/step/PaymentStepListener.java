package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.messaging.SagaMessageCodec;
import com.vetautet.ddd.application.saga.SagaReplyPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.enums.PaymentStatus;
import com.vetautet.ddd.domain.model.enums.StepResult;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * PAYMENT step worker.
 *
 * <p>Two failure kinds are handled differently: a business failure (card declined) is reported as
 * a failed step so the saga compensates, while an infrastructure failure is allowed to propagate
 * so Kafka retries with backoff and eventually parks the message on the DLT.
 */
@Component
@Slf4j
public class PaymentStepListener {

    private final SagaMessageCodec sagaMessageCodec;
    private final PaymentDomainService paymentDomainService;
    private final SagaReplyPublisher sagaReplyPublisher;

    public PaymentStepListener(SagaMessageCodec sagaMessageCodec,
                               PaymentDomainService paymentDomainService,
                               SagaReplyPublisher sagaReplyPublisher) {
        this.sagaMessageCodec = sagaMessageCodec;
        this.paymentDomainService = paymentDomainService;
        this.sagaReplyPublisher = sagaReplyPublisher;
    }

    @KafkaListener(
            topics = KafkaTopics.COMMAND_PAYMENT,
            groupId = KafkaTopics.GROUP_PAYMENT,
            containerFactory = "kafkaListenerContainerFactory")
    public void onPaymentCommand(String payload) {
        SagaMessage command = sagaMessageCodec.decode(payload);
        log.debug("PAYMENT command received for order {} - action {}",
                command.getOrderNumber(), command.getAction());

        if (command.isCompensation()) {
            compensate(command);
            return;
        }
        execute(command);
    }

    private void execute(SagaMessage command) {
        OrderContext context = command.getContext();
        try {
            PaymentTransaction payment = paymentDomainService.charge(
                    command.getOrderNumber(),
                    context.getUserId(),
                    context.getTotalAmount(),
                    context.getPaymentMethod());

            if (payment != null && payment.statusEnum() == PaymentStatus.CAPTURED) {
                sagaReplyPublisher.publish(command.reply(StepResult.SUCCESS, null, null));
            } else {
                String reason = payment == null ? "NO_TRANSACTION" : payment.getFailureReason();
                log.warn("PAYMENT step failed for order {} - {}", command.getOrderNumber(), reason);
                sagaReplyPublisher.publish(
                        command.reply(StepResult.FAILED, "PAYMENT_DECLINED", reason));
            }

        } catch (BusinessException e) {
            log.warn("PAYMENT step rejected for order {} - {}: {}",
                    command.getOrderNumber(), e.getCode(), e.getMessage());
            sagaReplyPublisher.publish(command.reply(StepResult.FAILED, e.getCode(), e.getMessage()));
        }
        // Anything else escapes on purpose - see the class comment.
    }

    /**
     * A failure here is not reported as a failed step: there is no compensating the compensation.
     * Throwing lets Kafka retry and eventually park it on the DLT, with the saga left COMPENSATING
     * so the reconciliation job and monitoring can see it.
     */
    private void compensate(SagaMessage command) {
        boolean refunded = paymentDomainService.refund(command.getOrderNumber());

        if (!refunded) {
            log.error("Refund failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException(
                    "Refund failed for order " + command.getOrderNumber() + " - will retry");
        }
        sagaReplyPublisher.publish(command.reply(StepResult.COMPENSATED, null, null));
    }
}
