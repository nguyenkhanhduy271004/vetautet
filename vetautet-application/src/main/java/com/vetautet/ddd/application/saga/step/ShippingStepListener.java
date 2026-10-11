package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.enums.ShippingStatus;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** SHIPPING step worker - issues the e-ticket, the last step of the saga. */
@Component
@Slf4j
public class ShippingStepListener {

    private final SagaEventPublisher sagaEventPublisher;
    private final ShippingDomainService shippingDomainService;

    public ShippingStepListener(SagaEventPublisher sagaEventPublisher,
                                ShippingDomainService shippingDomainService) {
        this.sagaEventPublisher = sagaEventPublisher;
        this.shippingDomainService = shippingDomainService;
    }

    @KafkaListener(
            topics = KafkaTopics.COMMAND_SHIPPING,
            groupId = KafkaTopics.GROUP_SHIPPING,
            containerFactory = "kafkaListenerContainerFactory")
    public void onCommand(String payload) {
        SagaEvent command = sagaEventPublisher.decode(payload);
        log.debug("SHIPPING command for order {} - compensate={}", command.getOrderNumber(), command.isCompensate());

        if (command.isCompensate()) {
            compensate(command);
        } else {
            execute(command);
        }
    }

    private void execute(SagaEvent command) {
        OrderContext context = command.getContext();
        try {
            ShippingOrder shipping = shippingDomainService.arrangeShipping(
                    command.getOrderNumber(),
                    context.getUserId(),
                    context.getDeliveryMethod(),
                    context.getRecipientName(),
                    context.getRecipientContact());

            if (shipping != null && shipping.statusEnum() == ShippingStatus.ISSUED) {
                sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(true, null));
            } else {
                String reason = shipping == null ? "NO_SHIPPING_RECORD" : shipping.getFailureReason();
                log.warn("SHIPPING step failed for order {} - {}", command.getOrderNumber(), reason);
                sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(false, reason));
            }

        } catch (BusinessException e) {
            log.warn("SHIPPING step rejected for order {} - {}", command.getOrderNumber(), e.getMessage());
            sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(false, e.getMessage()));
        }
    }

    private void compensate(SagaEvent command) {
        boolean cancelled = shippingDomainService.cancelShipping(command.getOrderNumber(), "Saga compensation");

        if (!cancelled) {
            log.error("Ticket revocation failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException("Ticket revocation failed for order " + command.getOrderNumber());
        }
        sagaEventPublisher.publish(KafkaTopics.SAGA_REPLY, command.reply(true, null));
    }
}
