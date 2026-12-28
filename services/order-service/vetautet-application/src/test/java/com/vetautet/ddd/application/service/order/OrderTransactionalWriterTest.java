package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.application.saga.SagaEvent;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;
import com.vetautet.ddd.domain.repository.PaymentRepository;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Every status change that admins hear about writes its OrderEvent in the same transaction. */
@ExtendWith(MockitoExtension.class)
class OrderTransactionalWriterTest {

    private static final String ORDER = "ORD-1";

    @Mock OrderDomainService orderDomainService;
    @Mock SagaDomainService sagaDomainService;
    @Mock SagaEventPublisher sagaEventPublisher;
    @Mock OrderEventPublisher orderEvents;
    @Mock PaymentAttemptRepository paymentAttempts;
    @Mock PaymentRepository payments;
    @Mock PromotionRepository promotions;
    @Mock PaymentRefundRepository refunds;
    @Mock TicketChangeWriter ticketChanges;

    private OrderTransactionalWriter writer;
    private final TicketOrder order = new TicketOrder()
            .setOrderNumber(ORDER).setUserId(7L).setQuantity(2).setTotalAmount(new BigDecimal("1500000.00"));

    @BeforeEach
    void setUp() {
        writer = new OrderTransactionalWriter(orderDomainService, sagaDomainService, sagaEventPublisher, orderEvents, paymentAttempts, payments, promotions, refunds, ticketChanges);
    }

    @Test
    void persistingAnOrderPublishesOrderPlaced() {
        writer.persistOrder(order, List.of(), "VNPAY", null);

        OrderEvent event = published();
        assertThat(event.getType()).isEqualTo(OrderEvent.Type.ORDER_PLACED);
        assertThat(event.getUserId()).isEqualTo(7L);
        assertThat(event.getQuantity()).isEqualTo(2);
        assertThat(event.getTotalAmount()).isEqualTo("1500000.00");
        assertThat(event.getPaymentMethod()).isEqualTo("VNPAY");
        assertThat(event.getEventId()).isNotBlank();
    }

    @Test
    void anOrderFailsWhenItsPromotionHasTooFewTicketsLeft() {
        RunningSale sale = new RunningSale().setPromotionId(3L).setTicketsLeft(2);
        when(promotions.takeTickets(sale, ORDER, 2)).thenReturn(true, false);

        writer.persistOrder(order, List.of(), "VNPAY", sale);
        assertThatThrownBy(() -> writer.persistOrder(order, List.of(), "VNPAY", sale)).isInstanceOf(PromotionSoldOutException.class);
    }

    @Test
    void startingPaymentPublishesPaymentSubmitted() {
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.CREATED, OrderStatus.PAYMENT_PROCESSING)).thenReturn(true);
        when(sagaDomainService.start(ORDER)).thenReturn(new SagaInstance().setOrderNumber(ORDER));

        writer.startPaymentSaga(ORDER, new OrderContext().setUserId(7L).setQuantity(2).setPaymentMethod("MOMO"));

        OrderEvent event = published();
        assertThat(event.getType()).isEqualTo(OrderEvent.Type.ORDER_PAYMENT_SUBMITTED);
        assertThat(event.getPaymentMethod()).isEqualTo("MOMO");
    }

    @Test
    void expiringAnUnpaidOrderPublishesOrderExpired() {
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.CREATED, OrderStatus.EXPIRED)).thenReturn(true);

        assertThat(writer.expireUnpaid(order)).isTrue();

        assertThat(published().getType()).isEqualTo(OrderEvent.Type.ORDER_EXPIRED);
    }

    @Test
    void losingThePayExpireRacePublishesNothing() {
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.CREATED, OrderStatus.EXPIRED)).thenReturn(false);

        assertThat(writer.expireUnpaid(order)).isFalse();

        verifyNoInteractions(orderEvents);
    }

    @Test
    void aCustomerReturnClosesTheOrderAndSendsTheSagaBackwards() {
        SagaInstance saga = new SagaInstance().setOrderNumber(ORDER);
        BigDecimal refund = new BigDecimal("1350000");
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.COMPLETED, OrderStatus.CANCELLED)).thenReturn(true);
        when(sagaDomainService.findByOrderNumber(ORDER)).thenReturn(saga);
        when(payments.agreeRefund(ORDER, refund)).thenReturn(true);
        when(sagaDomainService.advance(saga, SagaStep.SHIPPING, SagaStatus.COMPENSATING, OrderEvent.CUSTOMER_RETURN)).thenReturn(true);

        assertThat(writer.startReturn(ORDER, refund, new OrderContext().setUserId(7L).setQuantity(2), OrderEvent.CUSTOMER_RETURN)).isTrue();

        ArgumentCaptor<SagaEvent> command = ArgumentCaptor.forClass(SagaEvent.class);
        verify(sagaEventPublisher).enqueue(eq(MessageTopics.COMMAND_SHIPPING), command.capture());
        assertThat(command.getValue().isCompensate()).isTrue();
        assertThat(published().getReason()).isEqualTo(OrderEvent.CUSTOMER_RETURN);
    }

    @Test
    void onlyOneOfTwoReturnsStartsARefund() {
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.COMPLETED, OrderStatus.CANCELLED)).thenReturn(false);

        assertThat(writer.startReturn(ORDER, BigDecimal.ONE, new OrderContext(), OrderEvent.CUSTOMER_RETURN)).isFalse();

        verifyNoInteractions(payments, sagaEventPublisher, orderEvents);
    }

    @Test
    void aReturnWithoutACapturedPaymentIsRolledBack() {
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.COMPLETED, OrderStatus.CANCELLED)).thenReturn(true);

        assertThatThrownBy(() -> writer.startReturn(ORDER, BigDecimal.ONE, new OrderContext(), OrderEvent.CUSTOMER_RETURN))
                .isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(sagaEventPublisher, orderEvents);
    }

    @Test
    void halfAPaidRoundTripThatExpiredIsRefundedAlone() {
        PaymentAttempt attempt = new PaymentAttempt().setTxnRef("T-1").setOrderNumber(ORDER).setPairedOrder("ORD-2")
                .setAmount(new BigDecimal("2500000"));
        when(paymentAttempts.markPaid("T-1", "P-1")).thenReturn(true);
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.CREATED, OrderStatus.PAYMENT_PROCESSING)).thenReturn(true);
        when(orderDomainService.advanceStatus("ORD-2", OrderStatus.CREATED, OrderStatus.PAYMENT_PROCESSING)).thenReturn(false);
        when(sagaDomainService.start(ORDER)).thenReturn(new SagaInstance().setOrderNumber(ORDER));

        assertThat(writer.recordPaidAttempt(attempt, "P-1", new OrderContext().setTotalAmount(new BigDecimal("1500000")),
                new OrderContext().setTotalAmount(new BigDecimal("1000000"))))
                .isEqualTo(OrderTransactionalWriter.PaidAttemptOutcome.SAGA_STARTED);

        verify(refunds).schedule("HALF-T-1", "T-1", "ORD-2", new BigDecimal("1000000"));
    }

    private OrderEvent published() {
        ArgumentCaptor<OrderEvent> captor = ArgumentCaptor.forClass(OrderEvent.class);
        verify(orderEvents).enqueue(captor.capture());
        return captor.getValue();
    }
}
