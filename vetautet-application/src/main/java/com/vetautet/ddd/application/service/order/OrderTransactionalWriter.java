package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.infrastructure.messaging.kafka.KafkaTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Separate bean so @Transactional applies; a self-invocation would bypass the proxy. */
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
    public void persistOrder(TicketOrder order, List<TicketOrderItem> items) {
        orderDomainService.createOrder(order, items);
    }

    // CREATED -> PAYMENT_PROCESSING is the same CAS the timeout uses (CREATED -> EXPIRED), so pay and expire cannot both win.
    @Transactional
    public boolean startPaymentSaga(String orderNumber, OrderContext context) {
        if (!orderDomainService.advanceStatus(orderNumber, OrderStatus.CREATED, OrderStatus.PAYMENT_PROCESSING)) {
            return false;
        }
        SagaInstance saga = sagaDomainService.start(orderNumber);
        sagaEventPublisher.enqueue(KafkaTopics.COMMAND_PAYMENT, SagaEvent.command(orderNumber, SagaStep.PAYMENT, context));

        log.info("Order {} payment started - saga {}", orderNumber, saga.getSagaId());
        return true;
    }
}
