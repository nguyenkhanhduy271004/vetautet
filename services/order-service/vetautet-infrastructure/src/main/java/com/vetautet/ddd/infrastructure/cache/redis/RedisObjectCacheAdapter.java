package com.vetautet.ddd.infrastructure.cache.redis;

import com.vetautet.ddd.domain.port.ObjectCachePort;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class RedisObjectCacheAdapter implements ObjectCachePort {

    private final RedisInfrasService redisInfrasService;

    public RedisObjectCacheAdapter(RedisInfrasService redisInfrasService) {
        this.redisInfrasService = redisInfrasService;
    }

    @Override
    public <T> T get(String key, Class<T> type) {
        return redisInfrasService.getObject(key, type);
    }

    @Override
    public void put(String key, Object value, Duration ttl) {
        redisInfrasService.setObject(key, value, ttl);
    }

    @Override
    public void evict(String key) {
        redisInfrasService.delete(key);
    }
}
