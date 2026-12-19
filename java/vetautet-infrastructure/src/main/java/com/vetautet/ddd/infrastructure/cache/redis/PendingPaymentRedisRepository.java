package com.vetautet.ddd.infrastructure.cache.redis;

import com.vetautet.ddd.domain.port.PendingPaymentPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Repository
@Slf4j
public class PendingPaymentRedisRepository implements PendingPaymentPort {

    private final StringRedisTemplate stringRedisTemplate;

    public PendingPaymentRedisRepository(StringRedisTemplate stringRedisTemplate) {
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public void scheduleExpiry(String orderNumber, long expireAtEpochMillis) {
        stringRedisTemplate.opsForZSet().add(RedisKeys.ORDER_PAYMENT_EXPIRY, orderNumber, expireAtEpochMillis);
    }

    public List<String> pollExpired(long nowEpochMillis, int limit) {
        Set<String> due = stringRedisTemplate.opsForZSet()
                .rangeByScore(RedisKeys.ORDER_PAYMENT_EXPIRY, Double.NEGATIVE_INFINITY, nowEpochMillis, 0, limit);
        return due == null ? List.of() : new ArrayList<>(due);
    }

    public void remove(String orderNumber) {
        stringRedisTemplate.opsForZSet().remove(RedisKeys.ORDER_PAYMENT_EXPIRY, orderNumber);
    }

    public void saveContext(String orderNumber, String contextJson, Duration ttl) {
        stringRedisTemplate.opsForValue().set(RedisKeys.orderPaymentContext(orderNumber), contextJson, ttl);
    }

    public String loadContext(String orderNumber) {
        return stringRedisTemplate.opsForValue().get(RedisKeys.orderPaymentContext(orderNumber));
    }

    public void deleteContext(String orderNumber) {
        stringRedisTemplate.delete(RedisKeys.orderPaymentContext(orderNumber));
    }
}
