package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

/** MyBatis mapper for the saga tables - single tables, not partitioned. */
@Mapper
public interface SagaSqlMapper {

    int insert(@Param("saga") SagaInstance saga);

    SagaInstance findByOrderNumber(@Param("orderNumber") String orderNumber);

    /**
     * The CAS statement: {@code ... WHERE saga_id = ? AND version = ?}. MySQL reports 1 row
     * affected for the winner and 0 for everyone else, which is exactly the signal the
     * coordinator needs.
     */
    int compareAndSwap(@Param("sagaId") String sagaId,
                       @Param("expectedVersion") int expectedVersion,
                       @Param("nextStep") int nextStep,
                       @Param("nextStatus") int nextStatus,
                       @Param("lastError") String lastError);

    List<SagaInstance> findStale(@Param("updatedBefore") LocalDateTime updatedBefore,
                                 @Param("limit") int limit);
}
