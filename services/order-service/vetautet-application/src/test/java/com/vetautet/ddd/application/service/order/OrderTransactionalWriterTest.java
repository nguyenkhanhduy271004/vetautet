package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.messaging.OrderEventPublisher;
import com.vetautet.ddd.application.saga.SagaEventPublisher;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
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

    private OrderTransactionalWriter writer;
    private final TicketOrder order = new TicketOrder()
            .setOrderNumber(ORDER).setUserId(7L).setQuantity(2).setTotalAmount(new BigDecimal("1500000.00"));

    @BeforeEach
    void setUp() {
        writer = new OrderTransactionalWriter(orderDomainService, sagaDomainService, sagaEventPublisher, orderEvents, paymentAttempts);
    }

    @Test
    void persistingAnOrderPublishesOrderPlaced() {
        writer.persistOrder(order, List.of(), "VNPAY");

        OrderEvent event = published();
        assertThat(event.getType()).isEqualTo(OrderEvent.Type.ORDER_PLACED);
        assertThat(event.getUserId()).isEqualTo(7L);
        assertThat(event.getQuantity()).isEqualTo(2);
        assertThat(event.getTotalAmount()).isEqualTo("1500000.00");
        assertThat(event.getPaymentMethod()).isEqualTo("VNPAY");
        assertThat(event.getEventId()).isNotBlank();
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

    private OrderEvent published() {
        ArgumentCaptor<OrderEvent> captor = ArgumentCaptor.forClass(OrderEvent.class);
        verify(orderEvents).enqueue(captor.capture());
        return captor.getValue();
    }
}
