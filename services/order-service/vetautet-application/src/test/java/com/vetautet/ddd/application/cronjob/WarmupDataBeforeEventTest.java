package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.Seat;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.repository.SeatRepository;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WarmupDataBeforeEventTest {

    private final TicketDetailDomainService tickets = mock(TicketDetailDomainService.class);
    private final StockReservationPort stock = mock(StockReservationPort.class);
    private final SeatRepository seats = mock(SeatRepository.class);
    private final WarmupDataBeforeEvent warmup = new WarmupDataBeforeEvent(tickets, stock, seats, true);

    @BeforeEach
    void oneTripItem() {
        when(tickets.findSellableItems()).thenReturn(List.of(new TicketDetail().setId(1L).setTripId(9L)));
        when(stock.getStock(1L)).thenReturn(0);
    }

    @Test
    void aSoldOutTripIsNotLoadedAgain() {
        when(stock.seatsWarmedUp(1L)).thenReturn(true);
        warmup.warmUpMissingStock();
        verify(stock, never()).warmUpSeats(any(), any());
    }

    @Test
    void aTripWithEverySeatHeldIsLoadedAsSoldOut() {
        when(seats.findByTicketItemId(1L)).thenReturn(List.of(new Seat()));
        warmup.warmUpMissingStock();
        verify(stock).warmUpSeats(1L, List.of());
    }

    @Test
    void aTripWithoutSeatsYetIsLeftForLater() {
        warmup.warmUpMissingStock();
        verify(stock, never()).warmUpSeats(any(), any());
    }
}
