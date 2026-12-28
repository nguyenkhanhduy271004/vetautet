package com.vetautet.ddd.domain.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** What returning a ticket costs. Customers read the same rules in apps/bff/knowledge/policies/doi-tra-ve.md. */
@Component
public class RefundPolicy {

    private static final Duration MINIMUM_NOTICE = Duration.ofHours(4);
    private static final Duration EARLY_NOTICE = Duration.ofHours(24);
    private static final int EARLY_FEE = 10;
    private static final int LATE_FEE = 20;
    private static final int PROMOTION_EXTRA_FEE = 10;
    private static final int TET_FEE = 30;

    private final LocalDate tetFirstDay;
    private final LocalDate tetLastDay;

    /** The Tet peak, by departure date, both days included. */
    public RefundPolicy(@Value("${vetautet.refund.tet-first-day}") String tetFirstDay,
                        @Value("${vetautet.refund.tet-last-day}") String tetLastDay) {
        this.tetFirstDay = LocalDate.parse(tetFirstDay);
        this.tetLastDay = LocalDate.parse(tetLastDay);
    }

    public boolean isTooLate(LocalDateTime departure, LocalDateTime now) {
        return now.plus(MINIMUM_NOTICE).isAfter(departure);
    }

    public int feePercent(LocalDateTime departure, LocalDateTime now, boolean promotionPrice) {
        if (isTetPeak(departure)) {
            return TET_FEE;
        }
        int fee = now.plus(EARLY_NOTICE).isAfter(departure) ? LATE_FEE : EARLY_FEE;
        return promotionPrice ? fee + PROMOTION_EXTRA_FEE : fee;
    }

    /** What exchanging one ticket costs, besides the price difference. */
    public static final long EXCHANGE_FEE = 20_000;

    /** A ticket can be exchanged up to a day before its train leaves, but not for a departure in the Tet peak. */
    public boolean isExchangeable(LocalDateTime departure, LocalDateTime now) {
        return !now.plus(EARLY_NOTICE).isAfter(departure) && !isTetPeak(departure);
    }

    private boolean isTetPeak(LocalDateTime departure) {
        LocalDate day = departure.toLocalDate();
        return !day.isBefore(tetFirstDay) && !day.isAfter(tetLastDay);
    }

    /** Whole VND: the providers accept no decimals. */
    public BigDecimal refundAmount(BigDecimal paid, int feePercent) {
        return paid.multiply(BigDecimal.valueOf(100L - feePercent))
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP);
    }
}
