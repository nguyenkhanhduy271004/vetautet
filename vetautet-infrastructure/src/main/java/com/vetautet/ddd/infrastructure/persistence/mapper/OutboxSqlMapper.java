package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

/** MyBatis mapper for {@code outbox_message}. */
@Mapper
public interface OutboxSqlMapper {

    int insert(@Param("message") OutboxMessage message);

    /**
     * {@code SELECT ... FOR UPDATE SKIP LOCKED}. Must run inside a transaction - the rows stay
     * locked until commit so a second dispatcher pod skips past them to rows of its own.
     */
    List<OutboxMessage> lockBatchForDispatch(@Param("limit") int limit);

    int markSent(@Param("id") Long id);

    int markRetry(@Param("id") Long id, @Param("error") String error);

    int markDead(@Param("id") Long id, @Param("error") String error);

    int deleteSentBefore(@Param("before") LocalDateTime before, @Param("limit") int limit);
}
