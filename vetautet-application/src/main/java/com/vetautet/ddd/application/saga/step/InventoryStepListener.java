package com.vetautet.ddd.application.saga.step;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.messaging.SagaMessageCodec;
import com.vetautet.ddd.application.saga.SagaReplyPublisher;
import com.vetautet.ddd.domain.exception.BusinessException;
import com.vetautet.ddd.domain.model.enums.StepResult;
import com.vetautet.ddd.domain.service.InventoryDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * INVENTORY step worker - settles the stock decrement into MySQL.
 *
 * <p>It runs after payment on purpose: a seat should only leave the database inventory once the
 * money is in, and until then the Redis reservation is what holds it.
 */
@Component
@Slf4j
public class InventoryStepListener {

    private final SagaMessageCodec sagaMessageCodec;
    private final InventoryDomainService inventoryDomainService;
    private final SagaReplyPublisher sagaReplyPublisher;

    public InventoryStepListener(SagaMessageCodec sagaMessageCodec,
                                 InventoryDomainService inventoryDomainService,
                                 SagaReplyPublisher sagaReplyPublisher) {
        this.sagaMessageCodec = sagaMessageCodec;
        this.inventoryDomainService = inventoryDomainService;
        this.sagaReplyPublisher = sagaReplyPublisher;
    }

    @KafkaListener(
            topics = KafkaTopics.COMMAND_INVENTORY,
            groupId = KafkaTopics.GROUP_INVENTORY,
            containerFactory = "kafkaListenerContainerFactory")
    public void onInventoryCommand(String payload) {
        SagaMessage command = sagaMessageCodec.decode(payload);
        log.debug("INVENTORY command received for order {} - action {}",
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
            boolean confirmed = inventoryDomainService.confirmStock(
                    command.getOrderNumber(), context.getTicketItemId(), context.getQuantity());

            if (confirmed) {
                sagaReplyPublisher.publish(command.reply(StepResult.SUCCESS, null, null));
            } else {
                log.warn("INVENTORY step could not commit stock for order {}", command.getOrderNumber());
                sagaReplyPublisher.publish(command.reply(
                        StepResult.FAILED, "STOCK_CONFIRM_FAILED",
                        "Could not commit the stock decrement"));
            }

        } catch (BusinessException e) {
            // Almost always InsufficientStockException - Redis and MySQL have drifted apart.
            // Not retryable; the money has to go back to the customer.
            log.error("INVENTORY step failed for order {}: {}", command.getOrderNumber(), e.getMessage());
            sagaReplyPublisher.publish(command.reply(StepResult.FAILED, e.getCode(), e.getMessage()));
        }
    }

    private void compensate(SagaMessage command) {
        boolean released = inventoryDomainService.releaseStock(command.getOrderNumber());

        if (!released) {
            log.error("Stock release failed for order {} - will retry", command.getOrderNumber());
            throw new IllegalStateException(
                    "Stock release failed for order " + command.getOrderNumber() + " - will retry");
        }
        sagaReplyPublisher.publish(command.reply(StepResult.COMPENSATED, null, null));
    }
}
