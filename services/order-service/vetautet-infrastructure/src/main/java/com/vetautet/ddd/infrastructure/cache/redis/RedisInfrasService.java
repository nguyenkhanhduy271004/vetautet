package com.vetautet.ddd.infrastructure.cache.redis;

import org.springframework.data.redis.core.RedisTemplate;

import java.time.Duration;

public interface RedisInfrasService {
    void setInt(String key, Integer value);

    Integer getInt(String key);

    void setString(String key, String value);

    String getString(String key);

    void setObject(String key, Object value);

    void setObject(String key, Object value, Duration ttl);

    <T> T getObject(String key, Class<T> targetClass);

    void delete(String key);

    RedisTemplate<String, Object> getRedisTemplate();
}
