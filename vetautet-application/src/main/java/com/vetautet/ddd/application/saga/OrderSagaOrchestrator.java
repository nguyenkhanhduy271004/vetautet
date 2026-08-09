package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.SagaAction;
import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.messaging.SagaMessageCodec;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.enums.StepResult;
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
 * <p>Forward: ORDER -> PAYMENT -> INVENTORY -> SHIPPING. Backward on any failure: undo that step,
 * then every step before it in reverse, then cancel the order and return the Redis stock.
 *
 * <p>Three guards keep this correct under duplicate and out-of-order delivery, and all three are
 * needed: message dedup ({@code saga_step_log.message_id}), CAS on the saga version, and CAS on
 * the order status. Dedup alone is not enough - a stale reply from a retried step carries a
 * different message id and would slip straight past it.
 */
@Component
@Slf4j
public class OrderSagaOrchestrator {

    private final SagaMessageCodec sagaMessageCodec;
    private final SagaDomainService sagaDomainService;
    private final SagaTransitionWriter sagaTransitionWriter;
    private final OrderDomainService orderDomainService;
    private final StockRedisRepository stockRedisRepository;

    public OrderSagaOrchestrator(SagaMessageCodec sagaMessageCodec,
                                 SagaDomainService sagaDomainService,
                                 SagaTransitionWriter sagaTransitionWriter,
                                 OrderDomainService orderDomainService,
                                 StockRedisRepository stockRedisRepository) {
        this.sagaMessageCodec = sagaMessageCodec;
        this.sagaDomainService = sagaDomainService;
        this.sagaTransitionWriter = sagaTransitionWriter;
        this.orderDomainService = orderDomainService;
        this.stockRedisRepository = stockRedisRepository;
    }

    @KafkaListener(
            topics = KafkaTopics.SAGA_REPLY,
            groupId = KafkaTopics.GROUP_ORCHESTRATOR,
            containerFactory = "kafkaListenerContainerFactory")
    public void onSagaReply(String payload) {
        SagaMessage reply = sagaMessageCodec.decode(payload);
        log.debug("Saga reply received - order={} step={} action={} result={}",
                reply.getOrderNumber(), reply.getStep(), reply.getAction(), reply.getResult());

        boolean firstTime = sagaDomainService.recordStepOnce(
                reply.getSagaId(),
                reply.getOrderNumber(),
                reply.getStep(),
                reply.getResult() == null ? StepResult.FAILED : reply.getResult(),
                reply.getMessageId(),
                reply.getErrorMessage());

        if (!firstTime) {
            log.info("Duplicate saga reply {} for order {} - ignoring",
                    reply.getMessageId(), reply.getOrderNumber());
            return;
        }

        SagaInstance saga = sagaDomainService.findByOrderNumber(reply.getOrderNumber());
        if (saga == null) {
            log.error("No saga found for order {} - reply {} dropped",
                    reply.getOrderNumber(), reply.getMessageId());
            return;
        }
        if (saga.statusEnum().isTerminal()) {
            log.info("Saga {} already finished as {} - reply ignored", saga.getSagaId(), saga.statusEnum());
            return;
        }

        if (reply.getAction() == SagaAction.COMPENSATE) {
            onCompensationDone(saga, reply);
        } else if (reply.getResult() == StepResult.SUCCESS) {
            onStepSucceeded(saga, reply);
        } else {
            onStepFailed(saga, reply);
        }
    }

    private void onStepSucceeded(SagaInstance saga, SagaMessage reply) {
        SagaStep completed = reply.getStep();
        SagaStep next = completed.next();

        applyOrderStatusFor(completed, reply.getOrderNumber());

        if (next == SagaStep.DONE) {
            if (!sagaTransitionWriter.transitionOnly(saga, SagaStep.DONE, SagaStatus.COMPLETED, null)) {
                return;
            }
            orderDomainService.advanceStatus(reply.getOrderNumber(),
                    OrderStatus.SHIPPING_ARRANGED, OrderStatus.COMPLETED);
            log.info("Saga {} completed for order {}", saga.getSagaId(), reply.getOrderNumber());
            return;
        }

        SagaMessage command = SagaMessage.command(
                saga.getSagaId(), reply.getOrderNumber(), next, SagaAction.EXECUTE, reply.getContext());

        if (sagaTransitionWriter.transitionAndEnqueue(
                saga, next, SagaStatus.RUNNING, null, topicFor(next), command)) {
            log.info("Saga {} moved {} -> {} for order {}",
                    saga.getSagaId(), completed, next, reply.getOrderNumber());
        }
    }

    /**
     * Compensation starts at the failed step itself, not the one before it: a step can fail
     * halfway - the provider may have taken the money and then timed out - so its undo has to run
     * too. Every compensating action is a no-op when there is nothing to undo, which makes that
     * safe.
     */
    private void onStepFailed(SagaInstance saga, SagaMessage reply) {
        SagaStep failed = reply.getStep();
        String error = reply.getErrorCode() + ": " + reply.getErrorMessage();

        log.warn("Step {} failed for order {} ({}) - starting compensation",
                failed, reply.getOrderNumber(), error);

        SagaMessage compensation = SagaMessage.command(
                saga.getSagaId(), reply.getOrderNumber(), failed, SagaAction.COMPENSATE, reply.getContext());

        sagaTransitionWriter.transitionAndEnqueue(
                saga, failed, SagaStatus.COMPENSATING, error, topicFor(failed), compensation);
    }

    private void onCompensationDone(SagaInstance saga, SagaMessage reply) {
        SagaStep compensated = reply.getStep();
        SagaStep previous = compensated.previous();

        if (previous == SagaStep.ORDER) {
            finishCompensation(saga, reply);
            return;
        }

        SagaMessage compensation = SagaMessage.command(
                saga.getSagaId(), reply.getOrderNumber(), previous, SagaAction.COMPENSATE, reply.getContext());

        if (sagaTransitionWriter.transitionAndEnqueue(
                saga, previous, SagaStatus.COMPENSATING, saga.getLastError(),
                topicFor(previous), compensation)) {
            log.info("Saga {} compensating {} -> {} for order {}",
                    saga.getSagaId(), compensated, previous, reply.getOrderNumber());
        }
    }

    /**
     * Undo the ORDER step inline - only a Redis call and an UPDATE, no external system involved.
     *
     * <p>Redis is released before the saga is marked COMPENSATED: dying in between leaves the saga
     * COMPENSATING for the reconciliation job to surface, and the release script is idempotent so
     * a retry costs nothing. The reverse order could leave a saga marked done with the tickets
     * still locked away.
     */
    private void finishCompensation(SagaInstance saga, SagaMessage reply) {
        OrderContext context = reply.getContext();

        if (context != null) {
            stockRedisRepository.release(
                    context.getTicketItemId(),
                    context.getUserId(),
                    context.getQuantity(),
                    reply.getOrderNumber());
        } else {
            log.error("No context on the compensation reply for order {} - Redis stock must be "
                    + "reconciled manually", reply.getOrderNumber());
        }

        orderDomainService.forceStatus(reply.getOrderNumber(), OrderStatus.CANCELLED);

        if (sagaTransitionWriter.transitionOnly(
                saga, SagaStep.ORDER, SagaStatus.COMPENSATED, saga.getLastError())) {
            log.info("Saga {} fully compensated - order {} cancelled and stock returned",
                    saga.getSagaId(), reply.getOrderNumber());
        }
    }

    /** Applied with a CAS so replays cannot skip a state. */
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
