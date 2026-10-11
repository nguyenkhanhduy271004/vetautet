package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * The one component that knows the shape of the booking saga.
 *
 * <p>Forward: ORDER -> PAYMENT -> INVENTORY -> SHIPPING -> DONE. Backward on any failure: undo
 * that step, then every step before it in reverse, then cancel the order and return the Redis
 * stock. No step worker ever calls another step worker directly - they only ever reply here, and
 * this is the only place that decides what happens next.
 */
@Component
@Slf4j
public class OrderSagaCoordinator {

    private final SagaEventPublisher sagaEventPublisher;
    private final SagaDomainService sagaDomainService;
    private final OrderDomainService orderDomainService;
    private final StockRedisRepository stockRedisRepository;

    public OrderSagaCoordinator(SagaEventPublisher sagaEventPublisher,
                                SagaDomainService sagaDomainService,
                                OrderDomainService orderDomainService,
                                StockRedisRepository stockRedisRepository) {
        this.sagaEventPublisher = sagaEventPublisher;
        this.sagaDomainService = sagaDomainService;
        this.orderDomainService = orderDomainService;
        this.stockRedisRepository = stockRedisRepository;
    }

    @KafkaListener(
            topics = KafkaTopics.SAGA_REPLY,
            groupId = KafkaTopics.GROUP_ORCHESTRATOR,
            containerFactory = "kafkaListenerContainerFactory")
    public void onReply(String payload) {
        SagaEvent reply = sagaEventPublisher.decode(payload);
        log.debug("Saga reply - order={} step={} compensate={} success={}",
                reply.getOrderNumber(), reply.getStep(), reply.isCompensate(), reply.isSuccess());

        SagaInstance saga = sagaDomainService.findByOrderNumber(reply.getOrderNumber());
        if (saga == null) {
            log.error("No saga found for order {} - reply dropped", reply.getOrderNumber());
            return;
        }
        if (saga.statusEnum().isTerminal()) {
            log.info("Saga for order {} already finished as {} - reply ignored",
                    reply.getOrderNumber(), saga.statusEnum());
            return;
        }

        if (reply.isCompensate()) {
            onCompensationReply(saga, reply);
        } else if (reply.isSuccess()) {
            onStepSucceeded(saga, reply);
        } else {
            onStepFailed(saga, reply);
        }
    }

    private void onStepSucceeded(SagaInstance saga, SagaEvent reply) {
        applyOrderStatusFor(reply.getStep(), reply.getOrderNumber());

        SagaStep next = reply.getStep().next();
        if (next == SagaStep.DONE) {
            if (sagaDomainService.advance(saga, SagaStep.DONE, SagaStatus.COMPLETED, null)) {
                orderDomainService.advanceStatus(
                        reply.getOrderNumber(), OrderStatus.SHIPPING_ARRANGED, OrderStatus.COMPLETED);
                log.info("Saga completed for order {}", reply.getOrderNumber());
            }
            return;
        }

        if (sagaDomainService.advance(saga, next, SagaStatus.RUNNING, null)) {
            sagaEventPublisher.publish(topicFor(next),
                    SagaEvent.command(reply.getOrderNumber(), next, reply.getContext()));
            log.info("Order {} moved {} -> {}", reply.getOrderNumber(), reply.getStep(), next);
        }
    }

    /**
     * Compensation starts at the failed step itself, not the one before it: a step can fail
     * halfway - the provider may have taken the money and then timed out - so its undo has to run
     * too. Every compensating action is a no-op when there is nothing to undo, which makes that
     * safe.
     */
    private void onStepFailed(SagaInstance saga, SagaEvent reply) {
        log.warn("Step {} failed for order {} - {} - starting compensation",
                reply.getStep(), reply.getOrderNumber(), reply.getReason());

        if (sagaDomainService.advance(saga, reply.getStep(), SagaStatus.COMPENSATING, reply.getReason())) {
            sagaEventPublisher.publish(topicFor(reply.getStep()),
                    SagaEvent.compensateCommand(reply.getOrderNumber(), reply.getStep(), reply.getContext()));
        }
    }

    private void onCompensationReply(SagaInstance saga, SagaEvent reply) {
        SagaStep previous = reply.getStep().previous();

        if (previous == SagaStep.ORDER) {
            finishCompensation(saga, reply);
            return;
        }

        if (sagaDomainService.advance(saga, previous, SagaStatus.COMPENSATING, saga.getLastError())) {
            sagaEventPublisher.publish(topicFor(previous),
                    SagaEvent.compensateCommand(reply.getOrderNumber(), previous, reply.getContext()));
            log.info("Order {} compensating {} -> {}", reply.getOrderNumber(), reply.getStep(), previous);
        }
    }

    /**
     * Undo the ORDER step inline - only a Redis call and an UPDATE, no external system involved.
     */
    private void finishCompensation(SagaInstance saga, SagaEvent reply) {
        OrderContext context = reply.getContext();

        if (context != null) {
            stockRedisRepository.release(
                    context.getTicketItemId(), context.getUserId(), context.getQuantity(), reply.getOrderNumber());
        } else {
            log.error("No context on the compensation reply for order {} - Redis stock must be "
                    + "reconciled manually", reply.getOrderNumber());
        }

        orderDomainService.forceStatus(reply.getOrderNumber(), OrderStatus.CANCELLED);

        if (sagaDomainService.advance(saga, SagaStep.ORDER, SagaStatus.COMPENSATED, saga.getLastError())) {
            log.info("Saga for order {} fully compensated - order cancelled and stock returned",
                    reply.getOrderNumber());
        }
    }

    private void applyOrderStatusFor(SagaStep completed, String orderNumber) {
        switch (completed) {
            case PAYMENT -> orderDomainService.advanceStatus(
                    orderNumber, OrderStatus.CREATED, OrderStatus.PAID);
            case INVENTORY -> orderDomainService.advanceStatus(
                    orderNumber, OrderStatus.PAID, OrderStatus.INVENTORY_CONFIRMED);
            case SHIPPING -> orderDomainService.advanceStatus(
                    orderNumber, OrderStatus.INVENTORY_CONFIRMED, OrderStatus.SHIPPING_ARRANGED);
            default -> { /* ORDER and DONE carry no intermediate status change */ }
        }
    }

    private String topicFor(SagaStep step) {
        return switch (step) {
            case PAYMENT -> KafkaTopics.COMMAND_PAYMENT;
            case INVENTORY -> KafkaTopics.COMMAND_INVENTORY;
            case SHIPPING -> KafkaTopics.COMMAND_SHIPPING;
            case ORDER, DONE -> throw new IllegalStateException(
                    "Step " + step + " is handled inline and has no command topic");
        };
    }
}
