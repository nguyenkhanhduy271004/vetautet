package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface OutboxSqlMapper {

    int insert(@Param("message") OutboxMessage message);

    // FOR UPDATE SKIP LOCKED: must run in a transaction so concurrent dispatchers skip each other's rows.
    List<OutboxMessage> lockBatchForDispatch(@Param("limit") int limit);

    int markSent(@Param("id") Long id);

    int markRetry(@Param("id") Long id, @Param("error") String error);

    int markDead(@Param("id") Long id, @Param("error") String error);

    int deleteSentBefore(@Param("before") LocalDateTime before, @Param("limit") int limit);
}
