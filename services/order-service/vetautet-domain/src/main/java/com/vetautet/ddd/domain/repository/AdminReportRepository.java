package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.valueobject.AdminOrderFilter;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderRow;
import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.model.valueobject.OrderAttention;
import com.vetautet.ddd.domain.model.valueobject.OrderStatusCount;
import com.vetautet.ddd.domain.model.valueobject.RouteSales;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.domain.model.valueobject.TripOccupancy;

import java.time.LocalDateTime;
import java.util.List;

/** Read-only queries behind the admin dashboard. Every period is [from, to) on the order date. */
public interface AdminReportRepository {

    SalesTotals totals(LocalDateTime from, LocalDateTime to);

    /** Days without sales are absent. */
    List<DailySales> dailySales(LocalDateTime from, LocalDateTime to);

    List<OrderStatusCount> statusCounts(LocalDateTime from, LocalDateTime to);

    List<RouteSales> routeSales(LocalDateTime from, LocalDateTime to, int limit);

    /** @param soldSince how far back orders holding seats on those trips are looked up */
    List<TripOccupancy> upcomingTrips(LocalDateTime departingAfter, LocalDateTime soldSince, int limit);

    OrderAttention attention(LocalDateTime from, LocalDateTime to, LocalDateTime stuckBefore);

    long countOrders(AdminOrderFilter filter);

    List<AdminOrderRow> findOrders(AdminOrderFilter filter);
}
