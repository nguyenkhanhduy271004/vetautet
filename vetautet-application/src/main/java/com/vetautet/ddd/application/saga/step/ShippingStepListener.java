package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.messaging.SagaMessageCodec;
import com.vetautet.ddd.application.saga.SagaReplyPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.enums.ShippingStatus;
import com.vetautet.ddd.domain.model.enums.StepResult;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** SHIPPING step worker - issues the e-ticket, the last step of the saga. */
@Component
@Slf4j
public class ShippingStepListener {

    private final SagaMessageCodec sagaMessageCodec;
    private final ShippingDomainService shippingDomainService;
    private final SagaReplyPublisher sagaReplyPublisher;

    public ShippingStepListener(SagaMessageCodec sagaMessageCodec,
                                ShippingDomainService shippingDomainService,
                                SagaReplyPublisher sagaReplyPublisher) {
        this.sagaMessageCodec = sagaMessageCodec;
        this.shippingDomainService = shippingDomainService;
        this.sagaReplyPublisher = sagaReplyPublisher;
    }

    @KafkaListener(
            topics = KafkaTopics.COMMAND_SHIPPING,
            groupId = KafkaTopics.GROUP_SHIPPING,
            containerFactory = "kafkaListenerContainerFactory")
    public void onShippingCommand(String payload) {
        SagaMessage command = sagaMessageCodec.decode(payload);
        log.debug("SHIPPING command received for order {} - action {}",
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
            ShippingOrder shipping = shippingDomainService.arrangeShipping(
                    command.getOrderNumber(),
                    context.getUserId(),
                    context.getDeliveryMethod(),
                    context.getRecipientName(),
                    context.getRecipientContact());

            if (shipping != null && shipping.statusEnum() == ShippingStatus.ISSUED) {
                sagaReplyPublisher.publish(command.reply(StepResult.SUCCESS, null, null));
            } else {
                String reason = shipping == null ? "NO_SHIPPING_RECORD" : shipping.getFailureReason();
                log.warn("SHIPPING step failed for order {} - {}", command.getOrderNumber(), reason);
                sagaReplyPublisher.publish(
                        command.reply(StepResult.FAILED, "TICKET_ISSUE_FAILED", reason));
            }

        } catch (BusinessException e) {
            log.warn("SHIPPING step rejected for order {} - {}: {}",
                    command.getOrderNumber(), e.getCode(), e.getMessage());
            sagaReplyPublisher.publish(command.reply(StepResult.FAILED, e.getCode(), e.getMessage()));
        }
    }

    private void compensate(SagaMessage command) {
        boolean cancelled = shippingDomainService.cancelShipping(
                command.getOrderNumber(), "Saga compensation");

        if (!cancelled) {
            log.error("Ticket revocation failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException(
                    "Ticket revocation failed for order " + command.getOrderNumber() + " - will retry");
        }
        sagaReplyPublisher.publish(command.reply(StepResult.COMPENSATED, null, null));
    }
}
