package com.vetautet.ddd.infrastructure.persistence.partition;

import com.vetautet.ddd.domain.port.PartitionMaintenancePort;
import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.infrastructure.persistence.mapper.PartitionDdlMapper;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Set;

// Tables are created ahead of time so the first orders of a new month don't pile up behind a DDL lock.
@Component
@Slf4j
public class MonthlyPartitionManager implements PartitionMaintenancePort {

    private final PartitionDdlMapper partitionDdlMapper;
    /** Order history, the double-order check and the expiry job read past months, which a new database never had. */
    private static final int LOOKBACK_MONTHS = 11; // a customer can list up to 12 months, this one included

    private final int lookaheadMonths;

    private final Set<String> knownTables = new HashSet<>();

    public MonthlyPartitionManager(PartitionDdlMapper partitionDdlMapper,
                                   @Value("${vetautet.partition.lookahead-months:3}") int lookaheadMonths) {
        this.partitionDdlMapper = partitionDdlMapper;
        this.lookaheadMonths = lookaheadMonths;
    }

    @PostConstruct
    public void initOnStartup() {
        try {
            ensureUpcomingPartitions();
        } catch (Exception e) {
            log.error("Could not prepare monthly partitions on startup - check DDL permissions", e);
        }
    }

    public void ensureUpcomingPartitions() {
        PartitionKey cursor = PartitionKey.current().plusMonths(-LOOKBACK_MONTHS);
        log.debug("Ensuring partitions from {} up to {} month(s) ahead", cursor, lookaheadMonths);

        for (int i = -LOOKBACK_MONTHS; i <= lookaheadMonths; i++) {
            ensurePartition(cursor);
            cursor = cursor.plusMonths(1);
        }
    }

    public void ensurePartition(PartitionKey partition) {
        for (String baseTable : TableNames.MONTHLY_TABLES) {
            String tableName = partition.table(baseTable);

            synchronized (knownTables) {
                if (knownTables.contains(tableName)) {
                    continue;
                }
            }

            if (partitionDdlMapper.tableExists(tableName) == 0) {
                partitionDdlMapper.createTableLikeTemplate(tableName, TableNames.templateOf(baseTable));
                log.info("Created monthly partition table {}", tableName);
            }

            synchronized (knownTables) {
                knownTables.add(tableName);
            }
        }
    }

    public void dropPartition(PartitionKey partition) {
        for (String baseTable : TableNames.MONTHLY_TABLES) {
            String tableName = partition.table(baseTable);
            partitionDdlMapper.dropTable(tableName);
            synchronized (knownTables) {
                knownTables.remove(tableName);
            }
            log.warn("Dropped monthly partition table {}", tableName);
        }
    }
}
