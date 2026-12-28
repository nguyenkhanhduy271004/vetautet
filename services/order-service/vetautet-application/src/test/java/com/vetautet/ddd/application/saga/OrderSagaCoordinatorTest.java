package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.application.service.order.StockReleaseCoordinator;
import com.vetautet.ddd.application.service.order.TicketChangeWriter;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** State machine of the payment saga: ORDER -> PAYMENT -> INVENTORY -> SHIPPING -> DONE, with compensation. */
@ExtendWith(MockitoExtension.class)
class OrderSagaCoordinatorTest {

    private static final String ORDER = "ORD-1";

    @Mock SagaEventPublisher publisher;
    @Mock SagaDomainService sagaDomainService;
    @Mock OrderDomainService orderDomainService;
    @Mock StockReleaseCoordinator stockReleaseCoordinator;
    @Mock OrderEventPublisher orderEvents;
    @Mock TicketChangeWriter ticketChanges;

    private OrderSagaCoordinator coordinator;
    private final OrderContext context = new OrderContext()
            .setUserId(7L).setTicketItemId(100L).setQuantity(2).setTotalAmount(BigDecimal.TEN);

    @BeforeEach
    void setUp() {
        coordinator = new OrderSagaCoordinator(publisher, sagaDomainService, orderDomainService, stockReleaseCoordinator,
                orderEvents, ticketChanges);
    }

    @Test
    void successfulPaymentMovesTheOrderToPaidAndCommandsInventory() {
        SagaInstance saga = saga(SagaStep.PAYMENT, SagaStatus.RUNNING);
        when(sagaDomainService.advance(saga, SagaStep.INVENTORY, SagaStatus.RUNNING, null)).thenReturn(true);
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.PAYMENT_PROCESSING, OrderStatus.PAID)).thenReturn(true);

        receive(saga, reply(SagaStep.PAYMENT, false, true));

        SagaEvent command = enqueuedOn(MessageTopics.COMMAND_INVENTORY);
        assertThat(command.getStep()).isEqualTo(SagaStep.INVENTORY);
        assertThat(command.isCompensate()).isFalse();
        OrderEvent paid = publishedOrderEvent();
        assertThat(paid.getType()).isEqualTo(OrderEvent.Type.ORDER_PAID);
        assertThat(paid.getUserId()).isEqualTo(7L);
        assertThat(paid.getTotalAmount()).isEqualTo("10");
    }

    @Test
    void paymentReplyThatFindsTheOrderAlreadyMovedPublishesNoPaidEvent() {
        SagaInstance saga = saga(SagaStep.PAYMENT, SagaStatus.RUNNING);
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.PAYMENT_PROCESSING, OrderStatus.PAID)).thenReturn(false);

        receive(saga, reply(SagaStep.PAYMENT, false, true));

        verifyNoInteractions(orderEvents);
    }

    @Test
    void lastStepCompletesTheSagaAndTheOrder() {
        SagaInstance saga = saga(SagaStep.SHIPPING, SagaStatus.RUNNING);
        when(sagaDomainService.advance(saga, SagaStep.DONE, SagaStatus.COMPLETED, null)).thenReturn(true);
        when(orderDomainService.advanceStatus(any(), any(), any())).thenReturn(false);
        when(orderDomainService.advanceStatus(ORDER, OrderStatus.SHIPPING_ARRANGED, OrderStatus.COMPLETED)).thenReturn(true);

        receive(saga, reply(SagaStep.SHIPPING, false, true));

        verify(publisher, never()).enqueue(anyString(), any());
        OrderEvent completed = publishedOrderEvent();
        assertThat(completed.getType()).isEqualTo(OrderEvent.Type.ORDER_COMPLETED);
        assertThat(completed.getOrderNumber()).isEqualTo(ORDER);
    }

    @Test
    void losingTheCasRaceSendsNothing() {
        // Another consumer already advanced this saga: the version check fails, so no duplicate command.
        SagaInstance saga = saga(SagaStep.PAYMENT, SagaStatus.RUNNING);
        when(sagaDomainService.advance(saga, SagaStep.INVENTORY, SagaStatus.RUNNING, null)).thenReturn(false);

        receive(saga, reply(SagaStep.PAYMENT, false, true));

        verify(publisher, never()).enqueue(anyString(), any());
    }

    @Test
    void redeliveredReplyForAnEarlierStepIsIgnored() {
        SagaInstance saga = saga(SagaStep.INVENTORY, SagaStatus.RUNNING);

        receive(saga, reply(SagaStep.PAYMENT, false, true));

        verify(sagaDomainService, never()).advance(any(), any(), any(), any());
        verifyNoInteractions(orderDomainService);
    }

    @Test
    void replyForAFinishedSagaIsIgnored() {
        SagaInstance saga = saga(SagaStep.DONE, SagaStatus.COMPLETED);

        receive(saga, reply(SagaStep.SHIPPING, false, true));

        verify(sagaDomainService, never()).advance(any(), any(), any(), any());
    }

    @Test
    void failedStepStartsCompensatingThatSameStep() {
        SagaInstance saga = saga(SagaStep.INVENTORY, SagaStatus.RUNNING);
        when(sagaDomainService.advance(saga, SagaStep.INVENTORY, SagaStatus.COMPENSATING, "out of stock")).thenReturn(true);

        receive(saga, reply(SagaStep.INVENTORY, false, false).setReason("out of stock"));

        SagaEvent command = enqueuedOn(MessageTopics.COMMAND_INVENTORY);
        assertThat(command.isCompensate()).isTrue();
        assertThat(command.getStep()).isEqualTo(SagaStep.INVENTORY);
    }

    @Test
    void compensationWalksBackOneStepAtATime() {
        SagaInstance saga = saga(SagaStep.INVENTORY, SagaStatus.COMPENSATING).setLastError("boom");
        when(sagaDomainService.advance(saga, SagaStep.PAYMENT, SagaStatus.COMPENSATING, "boom")).thenReturn(true);

        receive(saga, reply(SagaStep.INVENTORY, true, true));

        SagaEvent command = enqueuedOn(MessageTopics.COMMAND_PAYMENT);
        assertThat(command.isCompensate()).isTrue();
        assertThat(command.getStep()).isEqualTo(SagaStep.PAYMENT);
    }

    @Test
    void fullyCompensatedSagaReturnsTheStockAndCancelsTheOrder() {
        SagaInstance saga = saga(SagaStep.PAYMENT, SagaStatus.COMPENSATING).setLastError("declined");
        when(sagaDomainService.advance(saga, SagaStep.ORDER, SagaStatus.COMPENSATED, "declined")).thenReturn(true);

        receive(saga, reply(SagaStep.PAYMENT, true, true));

        verify(stockReleaseCoordinator).release(100L, 7L, 2, ORDER);
        verify(orderDomainService).forceStatus(ORDER, OrderStatus.CANCELLED);
        verify(publisher, never()).enqueue(anyString(), any());
        OrderEvent cancelled = publishedOrderEvent();
        assertThat(cancelled.getType()).isEqualTo(OrderEvent.Type.ORDER_CANCELLED);
        assertThat(cancelled.getReason()).isEqualTo("declined");
    }

    @Test
    void aCustomerReturnFreesTheSeatsBeforeTheRefund() {
        SagaInstance saga = saga(SagaStep.INVENTORY, SagaStatus.COMPENSATING).setLastError(OrderEvent.CUSTOMER_RETURN);
        when(sagaDomainService.advance(saga, SagaStep.PAYMENT, SagaStatus.COMPENSATING, OrderEvent.CUSTOMER_RETURN))
                .thenReturn(true);

        receive(saga, reply(SagaStep.INVENTORY, true, true));

        verify(stockReleaseCoordinator).release(100L, 7L, 2, ORDER);
        assertThat(enqueuedOn(MessageTopics.COMMAND_PAYMENT).isCompensate()).isTrue();
    }

    @Test
    void aRefundedCustomerReturnIsNotReportedOrReleasedAgain() {
        SagaInstance saga = saga(SagaStep.PAYMENT, SagaStatus.COMPENSATING).setLastError(OrderEvent.CUSTOMER_RETURN);

        receive(saga, reply(SagaStep.PAYMENT, true, true));

        verify(sagaDomainService).advance(saga, SagaStep.ORDER, SagaStatus.COMPENSATED, OrderEvent.CUSTOMER_RETURN);
        verifyNoInteractions(stockReleaseCoordinator, orderEvents, orderDomainService);
    }

    private SagaInstance saga(SagaStep step, SagaStatus status) {
        return new SagaInstance().setOrderNumber(ORDER).withStep(step).withStatus(status);
    }

    private SagaEvent reply(SagaStep step, boolean compensate, boolean success) {
        return new SagaEvent().setOrderNumber(ORDER).setStep(step).setCompensate(compensate)
                .setSuccess(success).setContext(context);
    }

    private void receive(SagaInstance saga, SagaEvent reply) {
        when(publisher.decode("payload")).thenReturn(reply);
        when(sagaDomainService.findByOrderNumber(ORDER)).thenReturn(saga);
        coordinator.onReply("payload");
    }

    private OrderEvent publishedOrderEvent() {
        ArgumentCaptor<OrderEvent> captor = ArgumentCaptor.forClass(OrderEvent.class);
        verify(orderEvents).enqueue(captor.capture());
        return captor.getValue();
    }

    private SagaEvent enqueuedOn(String topic) {
        ArgumentCaptor<SagaEvent> captor = ArgumentCaptor.forClass(SagaEvent.class);
        verify(publisher).enqueue(org.mockito.ArgumentMatchers.eq(topic), captor.capture());
        return captor.getValue();
    }
}
