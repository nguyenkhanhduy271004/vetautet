package com.vetautet.ddd.application.model.admin;

import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.model.valueobject.OrderAttention;
import com.vetautet.ddd.domain.model.valueobject.OrderStatusCount;
import com.vetautet.ddd.domain.model.valueobject.RouteSales;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.domain.model.valueobject.TripOccupancy;

import java.util.List;

/**
 * @param previous totals of the period of the same length right before this one
 * @param daily    one entry per day of the period, days without sales included as zeros
 */
public record AdminOverviewDTO(SalesTotals current,
                               SalesTotals previous,
                               List<DailySales> daily,
                               List<OrderStatusCount> statuses,
                               List<RouteSales> routes,
                               List<TripOccupancy> upcomingTrips,
                               OrderAttention attention) {
}
