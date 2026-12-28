package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.messaging.OrderEvent;
import com.vetautet.ddd.application.model.order.CancellationResult;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.domain.service.RefundPolicy;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderCancellationServiceTest {

    private static final long OWNER = 7L;
    private static final long ITEM = 100L;
    private static final LocalDateTime ORDERED_AT = LocalDateTime.of(2026, 5, 1, 9, 0);

    @Mock OrderDomainService orders;
    @Mock PaymentDomainService payments;
    @Mock TicketDetailDomainService tickets;
    @Mock TrainTripDomainService trips;
    @Mock PromotionRepository promotions;
    @Mock OrderTransactionalWriter writer;
    @Mock TicketChangeWriter ticketChanges;

    private OrderCancellationService service;
    private final String number = OrderNumber.generate();
    private final TicketOrder order = new TicketOrder().setOrderNumber(number).setUserId(OWNER).setTicketItemId(ITEM)
            .setQuantity(2).setTotalAmount(new BigDecimal("1000000.00")).setOrderDate(ORDERED_AT)
            .withStatus(OrderStatus.COMPLETED);

    @BeforeEach
    void setUp() {
        // Tet far away from every departure used here.
        service = new OrderCancellationService(orders, payments, tickets, trips, promotions,
                new RefundPolicy("2000-01-01", "2000-01-02"), writer, ticketChanges);
        lenient().when(orders.findByOrderNumber(number)).thenReturn(order);
        lenient().when(tickets.getTicketDetailById(ITEM)).thenReturn(new TicketDetail().setTripId(9L));
        lenient().when(payments.findByOrderNumber(number)).thenReturn(new PaymentTransaction().setPaymentMethod("VNPAY"));
        lenient().when(promotions.findRunningSales(any(), any())).thenReturn(Map.of());
        departingIn(48);
    }

    @Test
    void quotesTheFeeAndTheRefund() {
        CancellationResult quote = service.quote(number, OWNER);

        assertThat(quote.accepted()).isTrue();
        assertThat(quote.feePercent()).isEqualTo(10);
        assertThat(quote.feeAmount()).isEqualByComparingTo("100000");
        assertThat(quote.refundAmount()).isEqualByComparingTo("900000");
        verifyNoInteractions(writer);
    }

    @Test
    void aTicketBoughtAtThePromotionPriceCostsMoreToReturn() {
        when(promotions.findRunningSales(List.of(ITEM), ORDERED_AT))
                .thenReturn(Map.of(ITEM, new RunningSale().setSalePrice(500_000)));
        assertThat(service.quote(number, OWNER).feePercent()).isEqualTo(20);

        // A sale was running, but this order paid another (lower regular) price.
        when(promotions.findRunningSales(List.of(ITEM), ORDERED_AT))
                .thenReturn(Map.of(ITEM, new RunningSale().setSalePrice(600_000)));
        assertThat(service.quote(number, OWNER).feePercent()).isEqualTo(10);
    }

    @Test
    void refusesOthersOrdersUnfinishedOrdersAndTrainsAboutToLeave() {
        assertThat(service.quote(number, 8L).failureCode()).isEqualTo("ORDER_NOT_FOUND");
        assertThat(service.quote("nonsense", OWNER).failureCode()).isEqualTo("ORDER_NOT_FOUND");
        order.withStatus(OrderStatus.CREATED);
        assertThat(service.quote(number, OWNER).failureCode()).isEqualTo("NOT_RETURNABLE");
        order.withStatus(OrderStatus.COMPLETED);
        departingIn(3);
        assertThat(service.cancel(number, OWNER, BigDecimal.ZERO).failureCode()).isEqualTo("TOO_LATE_TO_RETURN");
        verifyNoInteractions(writer);
    }

    @Test
    void ticketsWithoutATripAreLeftToTheCounter() {
        when(tickets.getTicketDetailById(ITEM)).thenReturn(new TicketDetail());
        assertThat(service.quote(number, OWNER).failureCode()).isEqualTo("NOT_RETURNABLE");
    }

    @Test
    void cancellingRefundsWhatTheCustomerWasShown() {
        when(writer.startReturn(eq(number), any(), any(), any())).thenReturn(true);

        assertThat(service.cancel(number, OWNER, new BigDecimal("900000")).accepted()).isTrue();

        ArgumentCaptor<BigDecimal> refund = ArgumentCaptor.forClass(BigDecimal.class);
        ArgumentCaptor<OrderContext> context = ArgumentCaptor.forClass(OrderContext.class);
        verify(writer).startReturn(eq(number), refund.capture(), context.capture(), eq(OrderEvent.CUSTOMER_RETURN));
        assertThat(refund.getValue()).isEqualByComparingTo("900000");
        assertThat(context.getValue().getTicketItemId()).isEqualTo(ITEM);
        assertThat(context.getValue().getQuantity()).isEqualTo(2);
    }

    @Test
    void returningOneTicketOfSeveralLeavesTheOrderOpen() {
        TicketOrderItem adult = new TicketOrderItem().setId(1L).setTicketPrice(new BigDecimal("570000"));
        TicketOrderItem child = new TicketOrderItem().setId(2L).setTicketPrice(new BigDecimal("430000"));
        when(orders.findItems(number)).thenReturn(List.of(adult, child));

        assertThat(service.cancel(number, OWNER, new BigDecimal("387000"), List.of(2)).refundAmount()).isEqualByComparingTo("387000");

        verify(ticketChanges).returnTickets(order, List.of(child), Map.of(2L, new BigDecimal("387000")), 0);
        verifyNoInteractions(writer);
    }

    @Test
    void returnedUsedAndExchangingTicketsCannotBeReturned() {
        TicketOrderItem ticket = new TicketOrderItem().setId(1L).setTicketPrice(new BigDecimal("1000000"));
        when(orders.findItems(number)).thenReturn(List.of(ticket));

        ticket.setUsedAt(LocalDateTime.now());
        assertThat(service.quote(number, OWNER).failureCode()).isEqualTo("TICKET_USED");
        ticket.setUsedAt(null).setExchangedTo("ORD-2");
        assertThat(service.quote(number, OWNER).failureCode()).isEqualTo("EXCHANGE_PENDING");
        ticket.setReturnedAt(LocalDateTime.now());
        assertThat(service.quote(number, OWNER, List.of(1)).failureCode()).isEqualTo("TICKET_CHANGED");
        order.setExchangeOf("ORD-0");
        assertThat(service.quote(number, OWNER).failureCode()).isEqualTo("EXCHANGED_TICKET");
    }

    @Test
    void aFeeThatRoseSinceTheQuoteNeedsANewAgreement() {
        departingIn(20);
        assertThat(service.cancel(number, OWNER, new BigDecimal("900000")).failureCode()).isEqualTo("REFUND_CHANGED");
        verifyNoInteractions(writer);
    }

    @Test
    void cancellingTwiceGivesTheSameAnswer() {
        order.withStatus(OrderStatus.CANCELLED);
        when(payments.findByOrderNumber(number))
                .thenReturn(new PaymentTransaction().setRefundAmount(new BigDecimal("900000.00")));

        CancellationResult again = service.cancel(number, OWNER, new BigDecimal("900000"));

        assertThat(again.accepted()).isTrue();
        assertThat(again.feePercent()).isEqualTo(10);
        assertThat(again.refundAmount()).isEqualByComparingTo("900000");
    }

    private void departingIn(int hours) {
        LocalDateTime departure = LocalDateTime.now().plusHours(hours);
        lenient().when(trips.getTripRouteInfo(9L)).thenReturn(new TripRouteInfo("SE1", "HAN", "SGN", departure, departure.plusDays(1)));
    }
}
