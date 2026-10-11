package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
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
 * Writes the order and the saga instance, then fires the first PAYMENT event - this is the
 * "create order -> fire event -> saga takes over" entry point.
 *
 * <p>A separate bean rather than a private method, because {@code @Transactional} is applied by a
 * proxy and a call between two methods of the same bean bypasses it entirely.
 */
@Component
@Slf4j
public class OrderTransactionalWriter {

    private final OrderDomainService orderDomainService;
    private final SagaDomainService sagaDomainService;
    private final SagaEventPublisher sagaEventPublisher;

    public OrderTransactionalWriter(OrderDomainService orderDomainService,
                                    SagaDomainService sagaDomainService,
                                    SagaEventPublisher sagaEventPublisher) {
        this.orderDomainService = orderDomainService;
        this.sagaDomainService = sagaDomainService;
        this.sagaEventPublisher = sagaEventPublisher;
    }

    @Transactional
    public void persistOrderAndStartSaga(TicketOrder order, List<TicketOrderItem> items, OrderContext context) {
        orderDomainService.createOrder(order, items);
        SagaInstance saga = sagaDomainService.start(order.getOrderNumber());

        sagaEventPublisher.publish(KafkaTopics.COMMAND_PAYMENT,
                SagaEvent.command(order.getOrderNumber(), SagaStep.PAYMENT, context));

        log.info("Order {} persisted and saga {} started", order.getOrderNumber(), saga.getSagaId());
    }
}
