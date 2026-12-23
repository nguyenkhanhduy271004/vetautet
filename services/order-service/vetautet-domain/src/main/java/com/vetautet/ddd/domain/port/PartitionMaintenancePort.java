package com.vetautet.ddd.domain.port;

/** Keeps the monthly partitions of the partitioned tables created ahead of time. */
public interface PartitionMaintenancePort {

    void ensureUpcomingPartitions();
}
