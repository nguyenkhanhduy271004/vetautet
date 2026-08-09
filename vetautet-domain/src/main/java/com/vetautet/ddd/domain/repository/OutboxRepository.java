package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.OutboxMessage;

import java.time.LocalDateTime;
import java.util.List;

/** Persistence port for the outbox table. */
public interface OutboxRepository {

    /** Must run in the same transaction as the business write that produced the event. */
    int insert(OutboxMessage message);

    /**
     * Claim a batch for this instance using {@code FOR UPDATE SKIP LOCKED}, so several dispatcher
     * pods get disjoint batches instead of blocking on each other.
     */
    List<OutboxMessage> lockBatchForDispatch(int limit);

    boolean markSent(Long id);

    boolean markRetry(Long id, String error);

    boolean markDead(Long id, String error);

    int deleteSentBefore(LocalDateTime before, int limit);
}
