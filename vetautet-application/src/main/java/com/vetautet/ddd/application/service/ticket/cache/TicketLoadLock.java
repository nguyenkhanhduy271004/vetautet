package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.infrastructure.distributed.redisson.RedisDistributedLocker;
import com.vetautet.ddd.infrastructure.distributed.redisson.RedisDistributedService;
import org.springframework.stereotype.Component;

import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Component
public class TicketLoadLock {

    private static final String LOCK_PREFIX = "PRO_LOCK_KEY_ITEM";
    private static final long WAIT_SECONDS = 1;
    private static final long LEASE_SECONDS = 5;

    private final RedisDistributedService redisDistributedService;

    public TicketLoadLock(RedisDistributedService redisDistributedService) {
        this.redisDistributedService = redisDistributedService;
    }

    public <T> T runExclusive(Long id, Supplier<T> whenAcquired, Supplier<T> whenBusy) {
        RedisDistributedLocker locker = redisDistributedService.getDistributedLock(LOCK_PREFIX + id);
        boolean acquired = false;
        try {
            acquired = locker.tryLock(WAIT_SECONDS, LEASE_SECONDS, TimeUnit.SECONDS);
            return acquired ? whenAcquired.get() : whenBusy.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return whenBusy.get();
        } finally {
            if (acquired) {
                locker.unlock();
            }
        }
    }
}
