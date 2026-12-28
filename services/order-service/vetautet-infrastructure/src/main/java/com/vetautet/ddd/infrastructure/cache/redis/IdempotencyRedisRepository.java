package com.vetautet.ddd.infrastructure.cache.redis;

import com.vetautet.ddd.domain.port.IdempotencyPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Repository;

import java.time.Duration;

// Backed by UNIQUE (user_id, idempotency_key) on the order table in case a Redis failover loses the key.
@Repository
@Slf4j
public class IdempotencyRedisRepository implements IdempotencyPort {

    private static final String IN_FLIGHT = "IN_FLIGHT";
    /** Only a request that is still running needs it. If the server died, the customer can retry after this. */
    private static final Duration IN_FLIGHT_TTL = Duration.ofMinutes(1);

    private final StringRedisTemplate stringRedisTemplate;
    private final Duration ttl;

    public IdempotencyRedisRepository(StringRedisTemplate stringRedisTemplate,
                                      @Value("${vetautet.order.idempotency-ttl-seconds:900}") long ttlSeconds) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.ttl = Duration.ofSeconds(ttlSeconds);
    }

    public boolean tryAcquire(Long userId, String idempotencyKey) {
        Boolean acquired = stringRedisTemplate.opsForValue()
                .setIfAbsent(RedisKeys.orderIdempotency(userId, idempotencyKey), IN_FLIGHT, IN_FLIGHT_TTL);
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

    public void release(Long userId, String idempotencyKey) {
        stringRedisTemplate.delete(RedisKeys.orderIdempotency(userId, idempotencyKey));
        log.debug("Released idempotency key {} for user {}", idempotencyKey, userId);
    }
}
