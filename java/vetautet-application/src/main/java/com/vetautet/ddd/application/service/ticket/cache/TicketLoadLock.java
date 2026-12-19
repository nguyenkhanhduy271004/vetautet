package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.domain.port.DistributedLockPort;
import org.springframework.stereotype.Component;

import java.util.function.Supplier;

@Component
public class TicketLoadLock {

    private static final String LOCK_PREFIX = "PRO_LOCK_KEY_ITEM";
    private static final long WAIT_SECONDS = 1;
    private static final long LEASE_SECONDS = 5;

    private final DistributedLockPort distributedLock;

    public TicketLoadLock(DistributedLockPort distributedLock) {
        this.distributedLock = distributedLock;
    }

    public <T> T runExclusive(Long id, Supplier<T> whenAcquired, Supplier<T> whenBusy) {
        return distributedLock.runExclusive(LOCK_PREFIX + id, WAIT_SECONDS, LEASE_SECONDS, whenAcquired, whenBusy);
    }
}
