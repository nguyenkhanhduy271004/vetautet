package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import com.vetautet.ddd.domain.repository.OutboxRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.OutboxSqlMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

@Repository
public class OutboxInfrasRepositoryImpl implements OutboxRepository {

    private final OutboxSqlMapper outboxSqlMapper;

    public OutboxInfrasRepositoryImpl(OutboxSqlMapper outboxSqlMapper) {
        this.outboxSqlMapper = outboxSqlMapper;
    }

    @Override
    public int insert(OutboxMessage message) {
        return outboxSqlMapper.insert(message);
    }

    @Override
    public List<OutboxMessage> lockBatchForDispatch(int limit) {
        List<OutboxMessage> batch = outboxSqlMapper.lockBatchForDispatch(limit);
        return batch == null ? Collections.emptyList() : batch;
    }

    @Override
    public boolean markSent(Long id) {
        return outboxSqlMapper.markSent(id) > 0;
    }

    @Override
    public boolean markRetry(Long id, String error) {
        return outboxSqlMapper.markRetry(id, error) > 0;
    }

    @Override
    public boolean markDead(Long id, String error) {
        return outboxSqlMapper.markDead(id, error) > 0;
    }

    @Override
    public int deleteSentBefore(LocalDateTime before, int limit) {
        return outboxSqlMapper.deleteSentBefore(before, limit);
    }
}
