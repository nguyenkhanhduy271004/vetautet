package com.vetautet.ddd.application.service.order.impl;

import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.service.order.OrderContextStore;
import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.application.service.payment.OnlinePaymentService;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.SeatReserveResult;
import com.vetautet.ddd.domain.model.valueobject.StockReserveResult;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.port.IdempotencyPort;
import com.vetautet.ddd.domain.port.PendingPaymentPort;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.repository.SeatRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * placeOrder's invariant: once stock/seats are held in Redis, every failure path must give them
 * back (and free the idempotency key), otherwise seats leak until someone fixes Redis by hand.
 */
@ExtendWith(MockitoExtension.class)
class OrderAppServiceImplTest {

    private static final long USER_ID = 7L;
    private static final long TICKET_ITEM_ID = 100L;
    private static final long TRIP_ID = 9L;
    private static final String KEY = "idem-1";

    @Mock StockReservationPort stockReservation;
    @Mock PendingPaymentPort pendingPayments;
    @Mock OnlinePaymentService onlinePaymentService;
    @Mock OrderPaymentTimeoutService orderPaymentTimeoutService;
    @Mock IdempotencyPort idempotencyStore;
    @Mock OrderTransactionalWriter orderTransactionalWriter;
    @Mock OrderDomainService orderDomainService;
    @Mock TicketDetailDomainService ticketDetailDomainService;
    @Mock PaymentDomainService paymentDomainService;
    @Mock ShippingDomainService shippingDomainService;
    @Mock SagaDomainService sagaDomainService;
    @Mock TrainTripDomainService trainTripDomainService;
    @Mock SeatRepository seatRepository;
    @Mock PromotionRepository promotionRepository;

    private static final TripRouteInfo TRIP = new TripRouteInfo("SE1", "HAN", "SGN",
            LocalDateTime.of(2027, 2, 1, 8, 0), LocalDateTime.of(2027, 2, 2, 20, 0));

    private OrderAppServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new OrderAppServiceImpl(stockReservation, new OrderContextStore(pendingPayments), onlinePaymentService, orderPaymentTimeoutService,
                idempotencyStore, orderTransactionalWriter, orderDomainService, ticketDetailDomainService,
                paymentDomainService, shippingDomainService, sagaDomainService, trainTripDomainService,
                seatRepository, promotionRepository, 5, 10);
        lenient().when(idempotencyStore.recallResult(USER_ID, KEY)).thenReturn(null);
        lenient().when(idempotencyStore.tryAcquire(USER_ID, KEY)).thenReturn(true);
        lenient().when(orderPaymentTimeoutService.paymentTimeout()).thenReturn(Duration.ofMinutes(15));
        lenient().when(orderPaymentTimeoutService.paymentDeadlineOf(any())).thenReturn(LocalDateTime.now().plusMinutes(15));
    }

    @Test
    void acceptsATripBookingAndKeepsTheSeatsHeld() {
        givenTripTicket(500_000L, 400_000L);
        when(trainTripDomainService.getTripRouteInfo(TRIP_ID)).thenReturn(TRIP);
        when(stockReservation.reserveSeats(TICKET_ITEM_ID, USER_ID, 1, 10))
                .thenReturn(new SeatReserveResult(StockReserveResult.RESERVED, List.of("A1")));

        PlaceOrderResult result = service.placeOrder(command(null));

        assertThat(result.isAccepted()).isTrue();
        assertThat(result.getOrderNumber()).isNotBlank();
        verify(orderTransactionalWriter).persistOrder(any(), anyList(), any());
        verify(stockReservation, never()).releaseSeats(anyLong(), anyLong(), anyList(), anyString());
        verify(idempotencyStore).rememberResult(eq(USER_ID), eq(KEY), anyString());
    }

    @Test
    void chargesTheRunningPromotionPriceOnlyWhenItIsLower() {
        assertThat(amountCharged(400_000L, 320_000L)).isEqualByComparingTo("320000");
        assertThat(amountCharged(400_000L, 450_000L)).isEqualByComparingTo("400000");
    }

    private BigDecimal amountCharged(long regular, long sale) {
        givenTripTicket(500_000L, regular);
        when(promotionRepository.findRunningSales(eq(List.of(TICKET_ITEM_ID)), any()))
                .thenReturn(Map.of(TICKET_ITEM_ID, new RunningSale().setTicketItemId(TICKET_ITEM_ID).setSalePrice(sale)));
        when(trainTripDomainService.getTripRouteInfo(TRIP_ID)).thenReturn(TRIP);
        when(stockReservation.reserveSeats(TICKET_ITEM_ID, USER_ID, 1, 10))
                .thenReturn(new SeatReserveResult(StockReserveResult.RESERVED, List.of("A1")));
        service.placeOrder(command(null));
        ArgumentCaptor<TicketOrder> order = ArgumentCaptor.forClass(TicketOrder.class);
        verify(orderTransactionalWriter, atLeastOnce()).persistOrder(order.capture(), anyList(), any());
        return order.getValue().getTotalAmount();
    }

    @Test
    void releasesSeatsAndIdempotencyKeyWhenPersistingFails() {
        givenTripTicket(500_000L, null);
        when(trainTripDomainService.getTripRouteInfo(TRIP_ID)).thenReturn(TRIP);
        when(stockReservation.reserveSeats(TICKET_ITEM_ID, USER_ID, 1, 10))
                .thenReturn(new SeatReserveResult(StockReserveResult.RESERVED, List.of("A1")));
        doThrow(new IllegalStateException("db down")).when(orderTransactionalWriter).persistOrder(any(), anyList(), any());

        assertThatThrownBy(() -> service.placeOrder(command(null))).hasMessage("db down");

        verify(stockReservation).releaseSeats(eq(TICKET_ITEM_ID), eq(USER_ID), eq(List.of("A1")), anyString());
        verify(idempotencyStore).release(USER_ID, KEY);
    }

    @Test
    void releasesSeatsWhenTheClientSentAMalformedDepartureTime() {
        // LocalDateTime.parse runs while building the order rows, i.e. after the seats are held.
        givenTripTicket(500_000L, null);
        when(trainTripDomainService.getTripRouteInfo(TRIP_ID)).thenReturn(null);
        when(stockReservation.reserveSeats(TICKET_ITEM_ID, USER_ID, 1, 10))
                .thenReturn(new SeatReserveResult(StockReserveResult.RESERVED, List.of("B2")));

        assertThatThrownBy(() -> service.placeOrder(command("not-a-date")));

        verify(stockReservation).releaseSeats(eq(TICKET_ITEM_ID), eq(USER_ID), eq(List.of("B2")), anyString());
        verify(idempotencyStore).release(USER_ID, KEY);
        verify(orderTransactionalWriter, never()).persistOrder(any(), anyList(), any());
    }

    @Test
    void neverReservesWhenTheTripLookupFails() {
        givenTripTicket(500_000L, null);
        when(trainTripDomainService.getTripRouteInfo(TRIP_ID)).thenThrow(new IllegalStateException("db down"));

        assertThatThrownBy(() -> service.placeOrder(command(null)));

        verify(stockReservation, never()).reserveSeats(anyLong(), anyLong(), anyInt(), anyInt());
    }

    @Test
    void rejectsAnUnpricedTicketBeforeReservingAnything() {
        givenTripTicket(null, null);

        PlaceOrderResult result = service.placeOrder(command(null));

        assertThat(result.isAccepted()).isFalse();
        assertThat(result.getFailureCode()).isEqualTo("INVALID_REQUEST");
        verify(stockReservation, never()).reserveSeats(anyLong(), anyLong(), anyInt(), anyInt());
        verify(idempotencyStore).release(USER_ID, KEY);
    }

    @Test
    void soldOutFreesTheIdempotencyKeyAndWritesNothing() {
        givenTripTicket(500_000L, null);
        when(stockReservation.reserveSeats(TICKET_ITEM_ID, USER_ID, 1, 10))
                .thenReturn(new SeatReserveResult(StockReserveResult.SOLD_OUT, List.of()));

        PlaceOrderResult result = service.placeOrder(command(null));

        assertThat(result.getFailureCode()).isEqualTo("SOLD_OUT");
        verify(idempotencyStore).release(USER_ID, KEY);
        verify(orderTransactionalWriter, never()).persistOrder(any(), anyList(), any());
    }

    @Test
    void replaysTheEarlierOrderForARepeatedIdempotencyKey() {
        when(idempotencyStore.recallResult(USER_ID, KEY)).thenReturn("ORD-OLD");

        PlaceOrderResult result = service.placeOrder(command(null));

        assertThat(result.isAccepted()).isTrue();
        assertThat(result.getOrderNumber()).isEqualTo("ORD-OLD");
        verify(stockReservation, never()).reserveSeats(anyLong(), anyLong(), anyInt(), anyInt());
    }

    private void givenTripTicket(Long priceOriginal, Long priceFlash) {
        when(ticketDetailDomainService.getTicketDetailById(TICKET_ITEM_ID)).thenReturn(new TicketDetail()
                .setId(TICKET_ITEM_ID)
                .setTripId(TRIP_ID)
                .setSeatClass("SOFT_SEAT")
                .setPriceOriginal(priceOriginal)
                .setPriceFlash(priceFlash));
    }


    @Test
    void treatsAMalformedOrderNumberAsNotFound() {
        // A user-typed URL such as /checkout/abc must not blow up partition routing (was gRPC UNKNOWN -> HTTP 500).
        assertThat(service.getOrder("ORDX")).isNull();
        assertThat(service.payOrder("ORDX", new PayOrderCommand().setUserId(USER_ID)).getFailureCode())
                .isEqualTo("ORDER_NOT_FOUND");
        verify(orderDomainService, never()).findByOrderNumber(anyString());
    }

    private static PlaceOrderCommand command(String departureTime) {
        return new PlaceOrderCommand()
                .setUserId(USER_ID)
                .setTicketItemId(TICKET_ITEM_ID)
                .setQuantity(1)
                .setIdempotencyKey(KEY)
                .setPassengers(List.of(new PlaceOrderCommand.PassengerCommand()
                        .setPassengerName("Nguyen Van A")
                        .setPassengerId("0123456789")
                        .setDepartureTime(departureTime)));
    }
}
