package com.vetautet.ddd.application.service.ticket.cache;

import org.springframework.stereotype.Component;

import java.time.Duration;

import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.port.ObjectCachePort;

@Component
public class TicketDetailDistributedCache {

    private static final String KEY_PREFIX = "PRO_TICKET:ITEM:V2:"; // V2: the old keys never expire
    private static final Duration TTL = Duration.ofMinutes(5);
    private static final Duration MISSING_TTL = Duration.ofSeconds(30);

    private final ObjectCachePort cache;

    public TicketDetailDistributedCache(ObjectCachePort cache) {
        this.cache = cache;
    }

    public TicketDetailCache get(Long id) {
        return cache.get(key(id), TicketDetailCache.class);
    }

    public void put(Long id, TicketDetailCache ticketDetail) {
        if (ticketDetail != null) {
            cache.put(key(id), ticketDetail, ticketDetail.getTicketDetail() == null ? MISSING_TTL : TTL);
        }
    }

    public void evict(Long id) {
        cache.evict(key(id));
    }

    private String key(Long id) {
        return KEY_PREFIX + id;
    }
}
