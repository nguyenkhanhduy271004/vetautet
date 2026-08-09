package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.infrastructure.persistence.partition.MonthlyPartitionManager;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps the monthly order tables ahead of the calendar.
 *
 * <p>Daily rather than monthly: a monthly cron that fires while the service is down would leave
 * the next month with no tables at all. Creating tables that already exist is a no-op.
 */
@Component
@Slf4j
public class PartitionMaintenanceJob {

    private final MonthlyPartitionManager monthlyPartitionManager;

    public PartitionMaintenanceJob(MonthlyPartitionManager monthlyPartitionManager) {
        this.monthlyPartitionManager = monthlyPartitionManager;
    }

    /** Quiet hours, since DDL takes a metadata lock. */
    @Scheduled(cron = "${vetautet.partition.maintenance-cron:0 0 2 * * *}")
    public void ensurePartitions() {
        try {
            log.debug("Running monthly partition maintenance");
            monthlyPartitionManager.ensureUpcomingPartitions();
        } catch (Exception e) {
            log.error("Monthly partition maintenance failed", e);
        }
    }
}
