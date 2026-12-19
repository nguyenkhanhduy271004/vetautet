package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface SagaSqlMapper {

    int insert(@Param("saga") SagaInstance saga);

    SagaInstance findByOrderNumber(@Param("orderNumber") String orderNumber);

    int compareAndSwap(@Param("sagaId") String sagaId,
                       @Param("expectedVersion") int expectedVersion,
                       @Param("nextStep") int nextStep,
                       @Param("nextStatus") int nextStatus,
                       @Param("lastError") String lastError);

    List<SagaInstance> findStale(@Param("updatedBefore") LocalDateTime updatedBefore,
                                 @Param("limit") int limit);
}
