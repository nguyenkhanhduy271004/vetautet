package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.valueobject.AdminOrderFilter;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderRow;
import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.model.valueobject.OrderAttention;
import com.vetautet.ddd.domain.model.valueobject.OrderStatusCount;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.domain.model.valueobject.RouteSales;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.domain.model.valueobject.TripOccupancy;
import com.vetautet.ddd.domain.repository.AdminReportRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.AdminReportSqlMapper;
import com.vetautet.ddd.infrastructure.persistence.mapper.PartitionDdlMapper;
import com.vetautet.ddd.infrastructure.persistence.partition.TableNames;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

@Repository
public class AdminReportInfrasRepositoryImpl implements AdminReportRepository {

    private final AdminReportSqlMapper mapper;
    private final PartitionDdlMapper partitionDdlMapper;

    public AdminReportInfrasRepositoryImpl(AdminReportSqlMapper mapper, PartitionDdlMapper partitionDdlMapper) {
        this.mapper = mapper;
        this.partitionDdlMapper = partitionDdlMapper;
    }

    /** Months of [from, to) that have a table; a month nobody ordered in may never have been created. */
    private List<String> months(LocalDateTime from, LocalDateTime to) {
        List<String> months = new ArrayList<>();
        YearMonth last = YearMonth.from(to.minusNanos(1));
        for (YearMonth month = YearMonth.from(from); !month.isAfter(last); month = month.plusMonths(1)) {
            PartitionKey partition = PartitionKey.of(month);
            if (partitionDdlMapper.tableExists(partition.table(TableNames.TICKET_ORDER)) > 0) {
                months.add(partition.value());
            }
        }
        return months;
    }

    @Override
    public SalesTotals totals(LocalDateTime from, LocalDateTime to) {
        List<String> months = months(from, to);
        return months.isEmpty() ? new SalesTotals() : mapper.totals(months, from, to);
    }

    @Override
    public List<DailySales> dailySales(LocalDateTime from, LocalDateTime to) {
        List<String> months = months(from, to);
        return months.isEmpty() ? List.of() : mapper.dailySales(months, from, to);
    }

    @Override
    public List<OrderStatusCount> statusCounts(LocalDateTime from, LocalDateTime to) {
        List<String> months = months(from, to);
        return months.isEmpty() ? List.of() : mapper.statusCounts(months, from, to);
    }

    @Override
    public List<RouteSales> routeSales(LocalDateTime from, LocalDateTime to, int limit) {
        List<String> months = months(from, to);
        return months.isEmpty() ? List.of() : mapper.routeSales(months, from, to, limit);
    }

    @Override
    public List<TripOccupancy> upcomingTrips(LocalDateTime departingAfter, LocalDateTime soldSince, int limit) {
        return mapper.upcomingTrips(months(soldSince, departingAfter.plusNanos(1)), departingAfter, limit);
    }

    @Override
    public OrderAttention attention(LocalDateTime from, LocalDateTime to, LocalDateTime stuckBefore) {
        List<String> months = months(from, to);
        return months.isEmpty() ? new OrderAttention() : mapper.attention(months, from, to, stuckBefore);
    }

    @Override
    public long countOrders(AdminOrderFilter filter) {
        List<String> months = months(filter.getFrom(), filter.getTo());
        return months.isEmpty() ? 0 : mapper.countOrders(months, filter);
    }

    @Override
    public List<AdminOrderRow> findOrders(AdminOrderFilter filter) {
        List<String> months = months(filter.getFrom(), filter.getTo());
        return months.isEmpty() ? List.of() : mapper.findOrders(months, filter);
    }
}
