package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.messaging.MessageTopics;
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
    private final OrderEventPublisher orderEventPublisher;
    private final PaymentAttemptRepository paymentAttempts;

    public enum PaidAttemptOutcome { SAGA_STARTED, REFUND_DUE, ALREADY_RECORDED }

    public OrderTransactionalWriter(OrderDomainService orderDomainService,
                                    SagaDomainService sagaDomainService,
                                    SagaEventPublisher sagaEventPublisher,
                                    OrderEventPublisher orderEventPublisher,
                                    PaymentAttemptRepository paymentAttempts) {
        this.orderDomainService = orderDomainService;
        this.sagaDomainService = sagaDomainService;
        this.sagaEventPublisher = sagaEventPublisher;
        this.orderEventPublisher = orderEventPublisher;
        this.paymentAttempts = paymentAttempts;
    }

    @Transactional
    public void persistOrder(TicketOrder order, List<TicketOrderItem> items, String paymentMethod) {
        orderDomainService.createOrder(order, items);
        orderEventPublisher.enqueue(
                OrderEvent.of(OrderEvent.Type.ORDER_PLACED, order).setPaymentMethod(paymentMethod));
    }

    // CREATED -> PAYMENT_PROCESSING is the same CAS the timeout uses (CREATED -> EXPIRED), so pay and expire cannot both win.
    @Transactional
    public boolean startPaymentSaga(String orderNumber, OrderContext context) {
        if (!orderDomainService.advanceStatus(orderNumber, OrderStatus.CREATED, OrderStatus.PAYMENT_PROCESSING)) {
            return false;
        }
        SagaInstance saga = sagaDomainService.start(orderNumber);
        sagaEventPublisher.enqueue(MessageTopics.COMMAND_PAYMENT, SagaEvent.command(orderNumber, SagaStep.PAYMENT, context));
        orderEventPublisher.enqueue(OrderEvent.of(OrderEvent.Type.ORDER_PAYMENT_SUBMITTED, orderNumber, context));

        log.info("Order {} payment started - saga {}", orderNumber, saga.getSagaId());
        return true;
    }

    /** One transaction: money recorded as received always has either a running saga or a refund to follow. */
    @Transactional
    public PaidAttemptOutcome recordPaidAttempt(PaymentAttempt attempt, String providerTxnId, OrderContext context) {
        if (!paymentAttempts.markPaid(attempt.getTxnRef(), providerTxnId)) {
            return PaidAttemptOutcome.ALREADY_RECORDED;
        }
        if (startPaymentSaga(attempt.getOrderNumber(), context)) {
            return PaidAttemptOutcome.SAGA_STARTED;
        }
        paymentAttempts.markRefundDue(attempt.getTxnRef());
        return PaidAttemptOutcome.REFUND_DUE;
    }

    /** The losing side of the pay/expire race gets false and publishes nothing. */
    @Transactional
    public boolean expireUnpaid(TicketOrder order) {
        if (!orderDomainService.advanceStatus(order.getOrderNumber(), OrderStatus.CREATED, OrderStatus.EXPIRED)) {
            return false;
        }
        orderEventPublisher.enqueue(OrderEvent.of(OrderEvent.Type.ORDER_EXPIRED, order));
        return true;
    }
}
