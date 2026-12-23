package com.vetautet.ddd.domain.port;

/** Shared (cross-instance) object cache. */
public interface ObjectCachePort {

    <T> T get(String key, Class<T> type);

    void put(String key, Object value);

    void evict(String key);
}
