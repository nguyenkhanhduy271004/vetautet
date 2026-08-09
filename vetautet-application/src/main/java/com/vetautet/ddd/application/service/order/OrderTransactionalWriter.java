package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.SagaAction;
import com.vetautet.ddd.application.messaging.SagaMessage;
import com.vetautet.ddd.application.outbox.OutboxWriter;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Writes the order, the saga instance and the first PAYMENT command in one transaction. Any
 * partial outcome is a bug with a customer attached: an order with no saga never gets paid, a
 * saga with no order fails on its first step.
 *
 * <p>A separate bean rather than a private method, because {@code @Transactional} is applied by a
 * proxy and a call between two methods of the same bean bypasses it entirely.
 */
@Component
@Slf4j
public class OrderTransactionalWriter {

    private final OrderDomainService orderDomainService;
    private final SagaDomainService sagaDomainService;
    private final OutboxWriter outboxWriter;

    public OrderTransactionalWriter(OrderDomainService orderDomainService,
                                    SagaDomainService sagaDomainService,
                                    OutboxWriter outboxWriter) {
        this.orderDomainService = orderDomainService;
        this.sagaDomainService = sagaDomainService;
        this.outboxWriter = outboxWriter;
    }

    @Transactional
    public void persistOrderAndStartSaga(TicketOrder order,
                                         List<TicketOrderItem> items,
                                         String sagaId,
                                         OrderContext context) {
        orderDomainService.createOrder(order, items);
        sagaDomainService.start(sagaId, order.getOrderNumber(), null);

        SagaMessage paymentCommand = SagaMessage.command(
                sagaId, order.getOrderNumber(), SagaStep.PAYMENT, SagaAction.EXECUTE, context);
        outboxWriter.enqueue(KafkaTopics.COMMAND_PAYMENT, "ORDER", paymentCommand);

        log.info("Order {} persisted and saga {} started", order.getOrderNumber(), sagaId);
    }
}
