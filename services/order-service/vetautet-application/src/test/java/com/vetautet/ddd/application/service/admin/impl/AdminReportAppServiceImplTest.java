package com.vetautet.ddd.application.service.admin.impl;

import com.vetautet.ddd.application.model.admin.AdminOrderQuery;
import com.vetautet.ddd.application.model.admin.AdminOverviewDTO;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderFilter;
import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.domain.repository.AdminReportRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminReportAppServiceImplTest {

    private static final LocalDate FROM = LocalDate.of(2026, 12, 1);
    private static final LocalDate TO = LocalDate.of(2026, 12, 7);

    @Mock
    private AdminReportRepository reports;
    @InjectMocks
    private AdminReportAppServiceImpl service;

    @Test
    void comparesWithThePrecedingPeriodOfTheSameLength() {
        SalesTotals current = new SalesTotals().setRevenue(10);
        SalesTotals previous = new SalesTotals().setRevenue(4);
        when(reports.totals(FROM.atStartOfDay(), LocalDate.of(2026, 12, 8).atStartOfDay())).thenReturn(current);
        when(reports.totals(LocalDate.of(2026, 11, 24).atStartOfDay(), FROM.atStartOfDay())).thenReturn(previous);

        AdminOverviewDTO overview = service.overview(FROM, TO);

        assertEquals(current, overview.current());
        assertEquals(previous, overview.previous());
    }

    @Test
    void daysWithoutSalesAreReturnedAsZero() {
        when(reports.dailySales(any(), any())).thenReturn(
                List.of(new DailySales().setDate(LocalDate.of(2026, 12, 3)).setRevenue(500)));

        List<DailySales> daily = service.overview(FROM, TO).daily();

        assertEquals(7, daily.size());
        assertEquals(0, daily.get(0).getRevenue());
        assertEquals(500, daily.get(2).getRevenue());
    }

    @Test
    void rejectsReversedAndOversizedRanges() {
        assertThrows(IllegalArgumentException.class, () -> service.overview(TO, FROM));
        assertThrows(IllegalArgumentException.class, () -> service.overview(FROM.minusYears(1), TO));
    }

    @Test
    void ordersWithoutDatesLookBackSeveralMonthsAndClampThePage() {
        when(reports.countOrders(any())).thenReturn(1L);
        service.orders(new AdminOrderQuery(null, TO, OrderStatus.EXPIRED, true, null, null, 0, 999));

        ArgumentCaptor<AdminOrderFilter> filter = ArgumentCaptor.forClass(AdminOrderFilter.class);
        verify(reports).findOrders(filter.capture());
        assertEquals(LocalDate.of(2026, 7, 1).atStartOfDay(), filter.getValue().getFrom());
        assertEquals(OrderStatus.EXPIRED.code(), filter.getValue().getStatus());
        assertEquals(0, filter.getValue().getOffset());
        assertEquals(100, filter.getValue().getLimit());
        assertTrue(filter.getValue().isNeedsAttention());
    }

    @Test
    void doesNotFetchRowsWhenNothingMatches() {
        when(reports.countOrders(any())).thenReturn(0L);
        assertTrue(service.orders(new AdminOrderQuery(FROM, TO, null, false, "x", null, 1, 20)).orders().isEmpty());
        verify(reports, never()).findOrders(any());
    }
}
