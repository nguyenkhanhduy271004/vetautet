package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.repository.PaymentRefundRepository;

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
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.domain.repository.PaymentRepository;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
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
    private final PaymentRepository payments;
    private final PromotionRepository promotions;
    private final PaymentRefundRepository refunds;
    private final TicketChangeWriter ticketChanges;

    public enum PaidAttemptOutcome { SAGA_STARTED, REFUND_DUE, ALREADY_RECORDED }

    public OrderTransactionalWriter(OrderDomainService orderDomainService,
                                    SagaDomainService sagaDomainService,
                                    SagaEventPublisher sagaEventPublisher,
                                    OrderEventPublisher orderEventPublisher,
                                    PaymentAttemptRepository paymentAttempts,
                                    PaymentRepository payments,
                                    PromotionRepository promotions,
                                    PaymentRefundRepository refunds,
                                    TicketChangeWriter ticketChanges) {
        this.orderDomainService = orderDomainService;
        this.sagaDomainService = sagaDomainService;
        this.sagaEventPublisher = sagaEventPublisher;
        this.orderEventPublisher = orderEventPublisher;
        this.paymentAttempts = paymentAttempts;
        this.payments = payments;
        this.promotions = promotions;
        this.refunds = refunds;
        this.ticketChanges = ticketChanges;
    }

    /**
     * @param sale the promotion the order is priced at; null at the regular price
     * @throws PromotionSoldOutException when the promotion no longer has that many tickets
     */
    @Transactional
    public void persistOrder(TicketOrder order, List<TicketOrderItem> items, String paymentMethod, RunningSale sale) {
        orderDomainService.createOrder(order, items);
        orderEventPublisher.enqueue(
                OrderEvent.of(OrderEvent.Type.ORDER_PLACED, order).setPaymentMethod(paymentMethod));
        // Last: every order of a limited promotion waits for the lock this takes.
        if (sale != null && !promotions.takeTickets(sale, order.getOrderNumber(), ticketsAt(sale, order, items))) {
            throw new PromotionSoldOutException(order.getOrderNumber());
        }
    }

    /** Saves an order that replaces tickets of {@code order.exchangeOf}, which nobody can use or return meanwhile. */
    @Transactional
    public void persistExchange(TicketOrder order, List<TicketOrderItem> items, String paymentMethod, RunningSale sale,
                                List<Long> replacedItemIds) {
        ticketChanges.lockForExchange(order.getExchangeOf(), replacedItemIds, order.getOrderNumber());
        persistOrder(order, items, paymentMethod, sale);
    }

    /** Passengers whose concession is cheaper than the promotion do not use it up. */
    private static int ticketsAt(RunningSale sale, TicketOrder order, List<TicketOrderItem> items) {
        BigDecimal salePrice = BigDecimal.valueOf(sale.getSalePrice());
        return items.isEmpty() ? order.getQuantity()
                : (int) items.stream().filter(item -> salePrice.compareTo(item.getTicketPrice()) == 0).count();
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
    public PaidAttemptOutcome recordPaidAttempt(PaymentAttempt attempt, String providerTxnId, OrderContext context,
                                                OrderContext pairedContext) {
        if (!paymentAttempts.markPaid(attempt.getTxnRef(), providerTxnId)) {
            return PaidAttemptOutcome.ALREADY_RECORDED;
        }
        boolean started = startPaymentSaga(attempt.getOrderNumber(), context);
        if (attempt.getPairedOrder() != null) {
            boolean pairStarted = startPaymentSaga(attempt.getPairedOrder(), pairedContext);
            if (started != pairStarted) {
                // One half of the round trip expired while the customer was paying: only its share goes back.
                String lost = started ? attempt.getPairedOrder() : attempt.getOrderNumber();
                BigDecimal kept = started ? context.getTotalAmount() : pairedContext.getTotalAmount();
                refunds.schedule("HALF-" + attempt.getTxnRef(), attempt.getTxnRef(), lost, attempt.getAmount().subtract(kept));
            }
            started |= pairStarted;
        }
        if (started) {
            return PaidAttemptOutcome.SAGA_STARTED;
        }
        paymentAttempts.markRefundDue(attempt.getTxnRef());
        return PaidAttemptOutcome.REFUND_DUE;
    }

    /**
     * Closes a completed order for good and sends its saga backwards. COMPLETED -> CANCELLED is a CAS, so of two
     * requests at the same time only one starts a refund.
     */
    @Transactional
    public boolean startReturn(String orderNumber, BigDecimal refundAmount, OrderContext context, String reason) {
        if (!orderDomainService.advanceStatus(orderNumber, OrderStatus.COMPLETED, OrderStatus.CANCELLED)) {
            return false;
        }
        ticketChanges.requireUntouched(orderNumber, OrderEvent.TRIP_CANCELLED.equals(reason));
        SagaInstance saga = sagaDomainService.findByOrderNumber(orderNumber);
        if (!payments.agreeRefund(orderNumber, refundAmount) || saga == null
                || !sagaDomainService.advance(saga, SagaStep.SHIPPING, SagaStatus.COMPENSATING, reason)) {
            throw new IllegalStateException("Order " + orderNumber + " is COMPLETED but its payment or saga is not");
        }
        sagaEventPublisher.enqueue(MessageTopics.COMMAND_SHIPPING,
                SagaEvent.compensateCommand(orderNumber, SagaStep.SHIPPING, context));
        orderEventPublisher.enqueue(OrderEvent.of(OrderEvent.Type.ORDER_CANCELLED, orderNumber, context)
                .setReason(reason));
        return true;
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
