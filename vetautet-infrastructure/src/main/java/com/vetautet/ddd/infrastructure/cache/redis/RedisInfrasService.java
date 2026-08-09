package com.vetautet.ddd.infrastructure.cache.redis;

import org.springframework.data.redis.core.RedisTemplate;

import java.time.Duration;

public interface RedisInfrasService {
    void setInt(String key, Integer value);

    Integer getInt(String key);

    void setString(String key, String value);

    String getString(String key);

    void setObject(String key, Object value);

    /**
     * Write with an expiry.
     *
     * <p>Worth preferring over the TTL-less variant for cached entities: without a TTL a cache
     * entry lives until something explicitly evicts it, and anything that never expires will
     * eventually go stale or leak.
     */
    void setObject(String key, Object value, Duration ttl);

    <T> T getObject(String key, Class<T> targetClass);

    //delete
    void delete(String key);

    RedisTemplate<String, Object> getRedisTemplate();
}
