package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.application.service.order.StockReleaseCoordinator;
import com.vetautet.ddd.application.service.order.TicketChangeWriter;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Slf4j
public class OrderSagaCoordinator {

    private final SagaEventPublisher sagaEventPublisher;
    private final SagaDomainService sagaDomainService;
    private final OrderDomainService orderDomainService;
    private final StockReleaseCoordinator stockReleaseCoordinator;
    private final OrderEventPublisher orderEventPublisher;
    private final TicketChangeWriter ticketChanges;

    public OrderSagaCoordinator(SagaEventPublisher sagaEventPublisher,
                                SagaDomainService sagaDomainService,
                                OrderDomainService orderDomainService,
                                StockReleaseCoordinator stockReleaseCoordinator,
                                OrderEventPublisher orderEventPublisher,
                                TicketChangeWriter ticketChanges) {
        this.sagaEventPublisher = sagaEventPublisher;
        this.sagaDomainService = sagaDomainService;
        this.orderDomainService = orderDomainService;
        this.stockReleaseCoordinator = stockReleaseCoordinator;
        this.orderEventPublisher = orderEventPublisher;
        this.ticketChanges = ticketChanges;
    }

    @KafkaListener(
            topics = MessageTopics.SAGA_REPLY,
            groupId = MessageTopics.GROUP_ORCHESTRATOR,
            containerFactory = "kafkaListenerContainerFactory")
    @Transactional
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
        // advance() CAS re-reads the version, so a redelivered reply for an earlier step would otherwise win and resend.
        if (reply.getStep() != saga.currentStepEnum() || reply.isCompensate() != saga.isCompensating()) {
            log.info("Stale reply for order {} ({} compensate={}) - saga is at {} {} - ignored",
                    reply.getOrderNumber(), reply.getStep(), reply.isCompensate(),
                    saga.currentStepEnum(), saga.statusEnum());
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
        applyOrderStatusFor(reply);

        SagaStep next = reply.getStep().next();
        if (next == SagaStep.DONE) {
            if (sagaDomainService.advance(saga, SagaStep.DONE, SagaStatus.COMPLETED, null)) {
                if (orderDomainService.advanceStatus(
                        reply.getOrderNumber(), OrderStatus.SHIPPING_ARRANGED, OrderStatus.COMPLETED)) {
                    ticketChanges.finishExchange(reply.getOrderNumber());
                    orderEventPublisher.enqueue(
                            OrderEvent.of(OrderEvent.Type.ORDER_COMPLETED, reply.getOrderNumber(), reply.getContext()));
                }
                log.info("Saga completed for order {}", reply.getOrderNumber());
            }
            return;
        }

        if (sagaDomainService.advance(saga, next, SagaStatus.RUNNING, null)) {
            sagaEventPublisher.enqueue(topicFor(next),
                    SagaEvent.command(reply.getOrderNumber(), next, reply.getContext()));
            log.info("Order {} moved {} -> {}", reply.getOrderNumber(), reply.getStep(), next);
        }
    }

    // Compensate the failed step itself too (it may have half-succeeded); undo actions are no-ops when nothing to undo.
    private void onStepFailed(SagaInstance saga, SagaEvent reply) {
        log.warn("Step {} failed for order {} - {} - starting compensation",
                reply.getStep(), reply.getOrderNumber(), reply.getReason());

        if (sagaDomainService.advance(saga, reply.getStep(), SagaStatus.COMPENSATING, reply.getReason())) {
            sagaEventPublisher.enqueue(topicFor(reply.getStep()),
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
            if (reply.getStep() == SagaStep.INVENTORY && isReturn(saga)) {
                // The order is closed already, so the seats need not wait for a refund that may take a while.
                releaseStock(reply);
            }
            sagaEventPublisher.enqueue(topicFor(previous),
                    SagaEvent.compensateCommand(reply.getOrderNumber(), previous, reply.getContext()));
            log.info("Order {} compensating {} -> {}", reply.getOrderNumber(), reply.getStep(), previous);
        }
    }

    private void finishCompensation(SagaInstance saga, SagaEvent reply) {
        if (isReturn(saga)) {
            // OrderTransactionalWriter closed the order and reported it, the seats went back after INVENTORY.
            sagaDomainService.advance(saga, SagaStep.ORDER, SagaStatus.COMPENSATED, saga.getLastError());
            log.info("Returned order {} is refunded", reply.getOrderNumber());
            return;
        }

        // Before the seats go back to Redis: whoever books one next waits for this transaction instead of colliding.
        orderDomainService.forceStatus(reply.getOrderNumber(), OrderStatus.CANCELLED);

        releaseStock(reply);

        if (sagaDomainService.advance(saga, SagaStep.ORDER, SagaStatus.COMPENSATED, saga.getLastError())) {
            OrderEvent cancelled = OrderEvent.of(OrderEvent.Type.ORDER_CANCELLED, reply.getOrderNumber(), reply.getContext());
            orderEventPublisher.enqueue(cancelled != null ? cancelled.setReason(saga.getLastError()) : null);
            log.info("Saga for order {} fully compensated - order cancelled and stock returned",
                    reply.getOrderNumber());
        }
    }

    /** The order was complete and is closed already, whoever asked for it. */
    private static boolean isReturn(SagaInstance saga) {
        return OrderEvent.CUSTOMER_RETURN.equals(saga.getLastError())
                || OrderEvent.TRIP_CANCELLED.equals(saga.getLastError());
    }

    private void releaseStock(SagaEvent reply) {
        OrderContext context = reply.getContext();
        if (context == null) {
            log.error("No context on the compensation reply for order {} - Redis stock must be "
                    + "reconciled manually", reply.getOrderNumber());
            return;
        }
        stockReleaseCoordinator.release(
                context.getTicketItemId(), context.getUserId(), context.getQuantity(), reply.getOrderNumber());
    }

    private void applyOrderStatusFor(SagaEvent reply) {
        String orderNumber = reply.getOrderNumber();
        switch (reply.getStep()) {
            case PAYMENT -> {
                if (orderDomainService.advanceStatus(orderNumber, OrderStatus.PAYMENT_PROCESSING, OrderStatus.PAID)) {
                    orderEventPublisher.enqueue(
                            OrderEvent.of(OrderEvent.Type.ORDER_PAID, orderNumber, reply.getContext()));
                }
            }
            case INVENTORY -> orderDomainService.advanceStatus(
                    orderNumber, OrderStatus.PAID, OrderStatus.INVENTORY_CONFIRMED);
            case SHIPPING -> orderDomainService.advanceStatus(
                    orderNumber, OrderStatus.INVENTORY_CONFIRMED, OrderStatus.SHIPPING_ARRANGED);
            default -> { }
        }
    }

    private String topicFor(SagaStep step) {
        return switch (step) {
            case PAYMENT -> MessageTopics.COMMAND_PAYMENT;
            case INVENTORY -> MessageTopics.COMMAND_INVENTORY;
            case SHIPPING -> MessageTopics.COMMAND_SHIPPING;
            case ORDER, DONE -> throw new IllegalStateException(
                    "Step " + step + " is handled inline and has no command topic");
        };
    }
}
