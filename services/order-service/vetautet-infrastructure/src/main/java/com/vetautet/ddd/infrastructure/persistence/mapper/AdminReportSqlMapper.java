package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.valueobject.AdminOrderFilter;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderRow;
import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.model.valueobject.OrderAttention;
import com.vetautet.ddd.domain.model.valueobject.OrderStatusCount;
import com.vetautet.ddd.domain.model.valueobject.RouteSales;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.domain.model.valueobject.TripOccupancy;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

// ${month} is interpolated into table names; safe only because the values always come from PartitionKey#value().
@Mapper
public interface AdminReportSqlMapper {

    SalesTotals totals(@Param("months") List<String> months,
                       @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    List<DailySales> dailySales(@Param("months") List<String> months,
                                @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    List<OrderStatusCount> statusCounts(@Param("months") List<String> months,
                                        @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    List<RouteSales> routeSales(@Param("months") List<String> months,
                                @Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                                @Param("limit") int limit);

    List<TripOccupancy> upcomingTrips(@Param("months") List<String> months,
                                      @Param("departingAfter") LocalDateTime departingAfter,
                                      @Param("limit") int limit);

    OrderAttention attention(@Param("months") List<String> months,
                             @Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                             @Param("stuckBefore") LocalDateTime stuckBefore);

    long countOrders(@Param("months") List<String> months, @Param("f") AdminOrderFilter filter);

    List<AdminOrderRow> findOrders(@Param("months") List<String> months, @Param("f") AdminOrderFilter filter);
}
