package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.infrastructure.cache.redis.RedisInfrasService;
import org.springframework.stereotype.Component;

@Component
public class TicketDetailDistributedCache {

    private static final String KEY_PREFIX = "PRO_TICKET:ITEM:";

    private final RedisInfrasService redisInfrasService;

    public TicketDetailDistributedCache(RedisInfrasService redisInfrasService) {
        this.redisInfrasService = redisInfrasService;
    }

    public TicketDetailCache get(Long id) {
        return redisInfrasService.getObject(key(id), TicketDetailCache.class);
    }

    public void put(Long id, TicketDetailCache ticketDetail) {
        if (ticketDetail != null) {
            redisInfrasService.setObject(key(id), ticketDetail);
        }
    }

    public void evict(Long id) {
        redisInfrasService.delete(key(id));
    }

    private String key(Long id) {
        return KEY_PREFIX + id;
    }
}
