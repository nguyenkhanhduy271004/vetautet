package com.vetautet.ddd.infrastructure.distributed.redisson;

import com.vetautet.ddd.domain.port.DistributedLockPort;
import org.springframework.stereotype.Component;

import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Component
public class RedissonDistributedLockAdapter implements DistributedLockPort {

    private final RedisDistributedService redisDistributedService;

    public RedissonDistributedLockAdapter(RedisDistributedService redisDistributedService) {
        this.redisDistributedService = redisDistributedService;
    }

    @Override
    public <T> T runExclusive(String key, long waitSeconds, long leaseSeconds,
                              Supplier<T> whenAcquired, Supplier<T> whenBusy) {
        RedisDistributedLocker locker = redisDistributedService.getDistributedLock(key);
        boolean acquired = false;
        try {
            acquired = locker.tryLock(waitSeconds, leaseSeconds, TimeUnit.SECONDS);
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
