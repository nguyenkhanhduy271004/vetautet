package com.vetautet.ddd.infrastructure.persistence.partition;

import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.infrastructure.persistence.mapper.PartitionDdlMapper;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Set;

/**
 * Keeps the monthly order tables rolling forward.
 *
 * <p>Creating them ahead of time matters: otherwise the first order of a new month pays for DDL,
 * and every concurrent request piles up behind the same DDL lock at the worst possible moment.
 *
 * <p>An in-memory set caches which tables are known to exist so the hot path never queries
 * {@code information_schema}.
 */
@Component
@Slf4j
public class MonthlyPartitionManager {

    private final PartitionDdlMapper partitionDdlMapper;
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
            // Never block startup: an operator may have created the tables by hand, or the
            // account may lack DDL rights in production.
            log.error("Could not prepare monthly partitions on startup - check DDL permissions", e);
        }
    }

    public void ensureUpcomingPartitions() {
        PartitionKey cursor = PartitionKey.current();
        log.debug("Ensuring partitions from {} for the next {} month(s)", cursor, lookaheadMonths);

        for (int i = 0; i <= lookaheadMonths; i++) {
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

    /** Destructive - only call after the month has been archived. Nothing invokes it automatically. */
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
