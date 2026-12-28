package com.vetautet.ddd.application.service.ticket.impl;

import com.vetautet.ddd.domain.port.StockCounterPort;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TicketOrderAppServiceImplTest {

    @Mock TicketDetailDomainService database;
    @Mock StockCounterPort counter;
    @InjectMocks TicketOrderAppServiceImpl service;

    @BeforeEach
    void redisHasStock() {
        when(counter.decreaseAtomically(1L, 2)).thenReturn(1);
    }

    @Test
    void casComparesWithTheDatabaseStockAndRetriesALostRace() {
        when(database.getStockAvailable(1L)).thenReturn(50, 48);
        when(database.decreaseStockLevel3Cas(1L, 50, 2)).thenReturn(false);
        when(database.decreaseStockLevel3Cas(1L, 48, 2)).thenReturn(true);

        assertTrue(service.decreaseStockLevel3Cas(1L, 2));
        verify(counter, never()).increase(anyLong(), anyInt());
    }

    @Test
    void redisStockIsGivenBackWhenTheDatabaseHasNone() {
        when(database.getStockAvailable(1L)).thenReturn(1);

        assertFalse(service.decreaseStockLevel3Cas(1L, 2));
        verify(counter).increase(1L, 2);
    }

    @Test
    void redisStockIsGivenBackWhenTheDatabaseFails() {
        when(database.decreaseStockLevel1(1L, 2)).thenThrow(new IllegalStateException("down"));

        assertFalse(service.decreaseStockLevel1(1L, 2));
        verify(counter).increase(1L, 2);
    }
}
