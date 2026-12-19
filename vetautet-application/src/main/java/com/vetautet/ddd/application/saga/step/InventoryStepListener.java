package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.service.InventoryDomainService;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class InventoryStepListener {

    private final SagaEventPublisher sagaEventPublisher;
    private final InventoryDomainService inventoryDomainService;

    public InventoryStepListener(SagaEventPublisher sagaEventPublisher,
                                 InventoryDomainService inventoryDomainService) {
        this.sagaEventPublisher = sagaEventPublisher;
        this.inventoryDomainService = inventoryDomainService;
    }

    @KafkaListener(
            topics = MessageTopics.COMMAND_INVENTORY,
            groupId = MessageTopics.GROUP_INVENTORY,
            containerFactory = "kafkaListenerContainerFactory")
    public void onCommand(String payload) {
        SagaEvent command = sagaEventPublisher.decode(payload);
        log.debug("INVENTORY command for order {} - compensate={}", command.getOrderNumber(), command.isCompensate());

        if (command.isCompensate()) {
            compensate(command);
        } else {
            execute(command);
        }
    }

    private void execute(SagaEvent command) {
        OrderContext context = command.getContext();
        try {
            boolean confirmed = inventoryDomainService.confirmStock(
                    command.getOrderNumber(), context.getTicketItemId(), context.getQuantity());

            if (confirmed) {
                sagaEventPublisher.publish(MessageTopics.SAGA_REPLY, command.reply(true, null));
            } else {
                log.warn("INVENTORY step could not commit stock for order {}", command.getOrderNumber());
                sagaEventPublisher.publish(MessageTopics.SAGA_REPLY,
                        command.reply(false, "Could not commit the stock decrement"));
            }

        } catch (BusinessException e) {
            // Redis/MySQL drift; not retryable, so fail the step to trigger the refund.
            log.error("INVENTORY step failed for order {}: {}", command.getOrderNumber(), e.getMessage());
            sagaEventPublisher.publish(MessageTopics.SAGA_REPLY, command.reply(false, e.getMessage()));
        }
    }

    private void compensate(SagaEvent command) {
        boolean released = inventoryDomainService.releaseStock(command.getOrderNumber());

        if (!released) {
            log.error("Stock release failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException("Stock release failed for order " + command.getOrderNumber());
        }
        sagaEventPublisher.publish(MessageTopics.SAGA_REPLY, command.reply(true, null));
    }
}
