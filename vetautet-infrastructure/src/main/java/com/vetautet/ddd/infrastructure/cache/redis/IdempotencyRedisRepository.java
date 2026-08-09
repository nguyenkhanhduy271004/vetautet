package com.vetautet.ddd.infrastructure.cache.redis;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Repository;

import java.time.Duration;

/**
 * Request-level idempotency for the place-order endpoint: {@code SET key NX EX ttl}. The first
 * request claims the key, retries are served its answer instead of booking again.
 *
 * <p>Not the last word - the order table also has UNIQUE {@code (user_id, idempotency_key)},
 * which still holds if a Redis failover loses the key.
 */
@Repository
@Slf4j
public class IdempotencyRedisRepository {

    private static final String IN_FLIGHT = "IN_FLIGHT";

    private final StringRedisTemplate stringRedisTemplate;
    private final Duration ttl;

    public IdempotencyRedisRepository(StringRedisTemplate stringRedisTemplate,
                                      @Value("${vetautet.order.idempotency-ttl-seconds:900}") long ttlSeconds) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.ttl = Duration.ofSeconds(ttlSeconds);
    }

    /** @return true if this caller won and should do the work */
    public boolean tryAcquire(Long userId, String idempotencyKey) {
        Boolean acquired = stringRedisTemplate.opsForValue()
                .setIfAbsent(RedisKeys.orderIdempotency(userId, idempotencyKey), IN_FLIGHT, ttl);
        boolean won = Boolean.TRUE.equals(acquired);
        if (!won) {
            log.info("Idempotency key {} for user {} is already in flight", idempotencyKey, userId);
        }
        return won;
    }

    public void rememberResult(Long userId, String idempotencyKey, String orderNumber) {
        stringRedisTemplate.opsForValue()
                .set(RedisKeys.orderResult(userId, idempotencyKey), orderNumber, ttl);
        log.debug("Cached order {} against idempotency key {}", orderNumber, idempotencyKey);
    }

    public String recallResult(Long userId, String idempotencyKey) {
        return stringRedisTemplate.opsForValue().get(RedisKeys.orderResult(userId, idempotencyKey));
    }

    /**
     * Drop the claim after a failure that produced no order - otherwise a transient error would
     * lock the customer out for the whole TTL.
     */
    public void release(Long userId, String idempotencyKey) {
        stringRedisTemplate.delete(RedisKeys.orderIdempotency(userId, idempotencyKey));
        log.debug("Released idempotency key {} for user {}", idempotencyKey, userId);
    }
}
