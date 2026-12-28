package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.service.RefundPolicy;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

/** The numbers customers are told in apps/bff/knowledge/policies/doi-tra-ve.md and ve-tet.md. */
class RefundPolicyTest {

    private static final LocalDateTime DEPARTURE = LocalDateTime.of(2027, 1, 20, 8, 0);
    private static final LocalDateTime TET_DEPARTURE = LocalDateTime.of(2027, 2, 16, 23, 0);

    private final RefundPolicy policy = new RefundPolicy("2027-02-01", "2027-02-16");

    @Test
    void ticketsCanBeReturnedUpToFourHoursBeforeDeparture() {
        assertThat(policy.isTooLate(DEPARTURE, DEPARTURE.minusHours(4))).isFalse();
        assertThat(policy.isTooLate(DEPARTURE, DEPARTURE.minusHours(4).plusSeconds(1))).isTrue();
        assertThat(policy.isTooLate(DEPARTURE, DEPARTURE.plusDays(1))).isTrue();
    }

    @Test
    void theFeeRisesInTheLastDayAndForPromotionPrices() {
        LocalDateTime early = DEPARTURE.minusHours(24);
        assertThat(policy.feePercent(DEPARTURE, early, false)).isEqualTo(10);
        assertThat(policy.feePercent(DEPARTURE, early.plusSeconds(1), false)).isEqualTo(20);
        assertThat(policy.feePercent(DEPARTURE, early, true)).isEqualTo(20);
        assertThat(policy.feePercent(DEPARTURE, early.plusSeconds(1), true)).isEqualTo(30);
    }

    @Test
    void tetTripsCostThirtyPercentWhenever() {
        assertThat(policy.feePercent(TET_DEPARTURE, TET_DEPARTURE.minusDays(40), true)).isEqualTo(30);
        assertThat(policy.feePercent(TET_DEPARTURE, TET_DEPARTURE.minusHours(5), false)).isEqualTo(30);
        assertThat(policy.feePercent(TET_DEPARTURE.plusDays(1), TET_DEPARTURE, false)).isEqualTo(10);
    }

    @Test
    void refundsAreWholeDong() {
        assertThat(policy.refundAmount(new BigDecimal("855555.00"), 10)).isEqualTo(new BigDecimal("770000"));
    }
}
