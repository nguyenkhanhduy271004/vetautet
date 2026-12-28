package com.vetautet.ddd.domain.port;

import java.time.Duration;

/** Shared (cross-instance) object cache. */
public interface ObjectCachePort {

    <T> T get(String key, Class<T> type);

    void put(String key, Object value, Duration ttl);

    void evict(String key);
}
