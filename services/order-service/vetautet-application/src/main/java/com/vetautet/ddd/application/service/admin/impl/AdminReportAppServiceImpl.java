package com.vetautet.ddd.application.service.admin.impl;

import com.vetautet.ddd.application.model.admin.AdminOrderPageDTO;
import com.vetautet.ddd.application.model.admin.AdminOrderQuery;
import com.vetautet.ddd.application.model.admin.AdminOverviewDTO;
import com.vetautet.ddd.application.service.admin.AdminReportAppService;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderFilter;
import com.vetautet.ddd.domain.model.valueobject.DailySales;
import com.vetautet.ddd.domain.repository.AdminReportRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AdminReportAppServiceImpl implements AdminReportAppService {

    static final int MAX_RANGE_DAYS = 186;
    /** Window of the "needs attention" counters and of an order search without dates. */
    static final int LOOKBACK_MONTHS = 5;
    /** A paid order normally gets its ticket within seconds. */
    static final int STUCK_AFTER_MINUTES = 15;

    private static final int TOP_ROUTES = 6;
    private static final int UPCOMING_TRIPS = 8;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_OFFSET = 10_000;

    private final AdminReportRepository reports;

    public AdminReportAppServiceImpl(AdminReportRepository reports) {
        this.reports = reports;
    }

    @Override
    public AdminOverviewDTO overview(LocalDate from, LocalDate to) {
        requireRange(from, to);
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.plusDays(1).atStartOfDay();
        long days = ChronoUnit.DAYS.between(from, to) + 1;

        return new AdminOverviewDTO(
                reports.totals(start, end),
                reports.totals(start.minusDays(days), start),
                fillGaps(from, to, reports.dailySales(start, end)),
                reports.statusCounts(start, end),
                reports.routeSales(start, end, TOP_ROUTES),
                reports.upcomingTrips(now, lookbackStart(now.toLocalDate()), UPCOMING_TRIPS),
                reports.attention(lookbackStart(now.toLocalDate()), now.plusDays(1),
                        now.minusMinutes(STUCK_AFTER_MINUTES)));
    }

    @Override
    public AdminOrderPageDTO orders(AdminOrderQuery query) {
        LocalDate to = query.to() == null ? LocalDate.now() : query.to();
        LocalDateTime start = query.from() == null ? lookbackStart(to) : query.from().atStartOfDay();
        requireRange(start.toLocalDate(), to);
        int limit = Math.min(Math.max(query.limit(), 1), MAX_PAGE_SIZE);
        int page = Math.max(query.page(), 1);
        long offset = (long) (page - 1) * limit;
        if (offset > MAX_OFFSET) {
            throw new IllegalArgumentException("Page is too deep; narrow the search instead");
        }

        AdminOrderFilter filter = new AdminOrderFilter()
                .setFrom(start)
                .setTo(to.plusDays(1).atStartOfDay())
                .setStatus(query.status() == null ? null : query.status().code())
                .setNeedsAttention(query.needsAttention())
                .setKeyword(query.keyword())
                .setUserId(query.userId())
                .setStuckBefore(LocalDateTime.now().minusMinutes(STUCK_AFTER_MINUTES))
                .setLimit(limit)
                .setOffset((int) offset);

        long total = reports.countOrders(filter);
        return new AdminOrderPageDTO(total == 0 ? List.of() : reports.findOrders(filter), total, page, limit);
    }

    private static LocalDateTime lookbackStart(LocalDate day) {
        return day.withDayOfMonth(1).minusMonths(LOOKBACK_MONTHS).atStartOfDay();
    }

    private static void requireRange(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("from must not be after to");
        }
        if (ChronoUnit.DAYS.between(from, to) >= MAX_RANGE_DAYS) {
            throw new IllegalArgumentException("The range is limited to " + MAX_RANGE_DAYS + " days");
        }
    }

    private static List<DailySales> fillGaps(LocalDate from, LocalDate to, List<DailySales> found) {
        Map<LocalDate, DailySales> byDate = found.stream()
                .collect(Collectors.toMap(DailySales::getDate, Function.identity()));
        List<DailySales> filled = new ArrayList<>();
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            filled.add(byDate.getOrDefault(day, new DailySales().setDate(day)));
        }
        return filled;
    }
}
