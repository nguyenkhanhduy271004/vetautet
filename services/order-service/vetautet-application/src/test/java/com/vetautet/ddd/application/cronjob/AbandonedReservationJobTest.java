package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.valueobject.ReservationHold;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AbandonedReservationJobTest {

    private final TicketDetailDomainService tickets = mock(TicketDetailDomainService.class);
    private final StockReservationPort stock = mock(StockReservationPort.class);
    private final OrderDomainService orders = mock(OrderDomainService.class);
    private final AbandonedReservationJob job = new AbandonedReservationJob(tickets, stock, orders, 300);

    private void givenHolds(ReservationHold... holds) {
        when(tickets.findSellableItems()).thenReturn(List.of(new TicketDetail().setId(1L)));
        when(stock.findHoldsOlderThan(1L, Duration.ofSeconds(300))).thenReturn(List.of(holds));
    }

    @Test
    void returnsWhatNoOrderWasSavedFor() {
        givenHolds(new ReservationHold("SEATS", 7L, 2, List.of("A1", "A2")), new ReservationHold("COUNT", 8L, 3, List.of()));
        job.releaseAbandonedReservations();
        verify(stock).releaseSeats(1L, 7L, List.of("A1", "A2"), "SEATS");
        verify(stock).release(1L, 8L, 3, "COUNT");
    }

    @Test
    void keepsTheSeatsOfASavedOrder() {
        givenHolds(new ReservationHold("SAVED", 7L, 1, List.of("A1")));
        when(orders.findByOrderNumber("SAVED")).thenReturn(new TicketOrder());
        job.releaseAbandonedReservations();
        verify(stock).confirmHold(1L, "SAVED");
        verify(stock, never()).releaseSeats(any(), any(), any(), any());
    }

    @Test
    void releasesNothingWhileTheDatabaseCannotAnswer() {
        givenHolds(new ReservationHold("UNKNOWN", 7L, 1, List.of("A1")), new ReservationHold("GONE", 7L, 1, List.of("A2")));
        when(orders.findByOrderNumber("UNKNOWN")).thenThrow(new IllegalStateException("db down"));
        job.releaseAbandonedReservations();
        verify(stock, never()).releaseSeats(1L, 7L, List.of("A1"), "UNKNOWN");
        verify(stock, never()).confirmHold(1L, "UNKNOWN");
        verify(stock, never()).release(any(), any(), anyInt(), any());
        verify(stock).releaseSeats(1L, 7L, List.of("A2"), "GONE"); // one failure does not stop the others
    }
}
