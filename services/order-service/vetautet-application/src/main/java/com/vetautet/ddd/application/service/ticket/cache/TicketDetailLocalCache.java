package com.vetautet.ddd.application.service.ticket.cache;

import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import org.springframework.stereotype.Component;

import java.util.concurrent.TimeUnit;

@Component
public class TicketDetailLocalCache {

    private final Cache<Long, TicketDetailCache> cache = CacheBuilder.newBuilder()
            .initialCapacity(10)
            .concurrencyLevel(12)
            .expireAfterWrite(10, TimeUnit.MINUTES)
            .build();

    public TicketDetailCache get(Long id) {
        return cache.getIfPresent(id);
    }

    public void put(Long id, TicketDetailCache ticketDetail) {
        if (ticketDetail != null) {
            cache.put(id, ticketDetail);
        }
    }

    public void invalidate(Long id) {
        cache.invalidate(id);
    }
}
