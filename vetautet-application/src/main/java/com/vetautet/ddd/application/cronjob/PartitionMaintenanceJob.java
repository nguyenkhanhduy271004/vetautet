package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.infrastructure.persistence.partition.MonthlyPartitionManager;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class PartitionMaintenanceJob {

    private final MonthlyPartitionManager monthlyPartitionManager;

    public PartitionMaintenanceJob(MonthlyPartitionManager monthlyPartitionManager) {
        this.monthlyPartitionManager = monthlyPartitionManager;
    }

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
