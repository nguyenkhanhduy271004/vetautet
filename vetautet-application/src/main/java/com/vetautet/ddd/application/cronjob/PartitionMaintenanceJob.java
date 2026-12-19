package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.port.PartitionMaintenancePort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class PartitionMaintenanceJob {

    private final PartitionMaintenancePort partitionMaintenance;

    public PartitionMaintenanceJob(PartitionMaintenancePort partitionMaintenance) {
        this.partitionMaintenance = partitionMaintenance;
    }

    @Scheduled(cron = "${vetautet.partition.maintenance-cron:0 0 2 * * *}")
    public void ensurePartitions() {
        try {
            log.debug("Running monthly partition maintenance");
            partitionMaintenance.ensureUpcomingPartitions();
        } catch (Exception e) {
            log.error("Monthly partition maintenance failed", e);
        }
    }
}
