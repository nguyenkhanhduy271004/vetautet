package com.vetautet.ddd.infrastructure.persistence.partition;

import com.vetautet.ddd.domain.model.valueobject.PartitionKey;
import com.vetautet.ddd.infrastructure.persistence.mapper.PartitionDdlMapper;
import org.junit.jupiter.api.Test;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class MonthlyPartitionManagerTest {

    /** On a new database "my orders" (up to 12 months) and the expiry job (last month) failed on missing tables. */
    @Test
    void aNewDatabaseGetsThePastMonthsThatQueriesReadToo() {
        PartitionDdlMapper ddl = mock(PartitionDdlMapper.class);

        new MonthlyPartitionManager(ddl, 3).ensureUpcomingPartitions();

        for (int offset : new int[]{-11, -1, 0, 3}) {
            verify(ddl).createTableLikeTemplate(
                    eq(PartitionKey.current().plusMonths(offset).table(TableNames.TICKET_ORDER)), any());
        }
        verify(ddl, times(15 * TableNames.MONTHLY_TABLES.length)).createTableLikeTemplate(any(), any());
    }
}
