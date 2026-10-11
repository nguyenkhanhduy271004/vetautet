package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.RedisInfrasService;
import com.vetautet.ddd.infrastructure.cache.redis.RedisKeys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.util.Collections;

@Service
@Slf4j
public class StockOrderCacheService {

    private static final String DECREASE_STOCK_LUA =
            "local stock = tonumber(redis.call('GET', KEYS[1])); "
                    + "if (stock >= tonumber(ARGV[1])) then "
                    + "   redis.call('SET', KEYS[1], stock - tonumber(ARGV[1])); "
                    + "   return 1; "
                    + "end; "
                    + "   return 0; ";

    private static final DefaultRedisScript<Long> DECREASE_STOCK_SCRIPT =
            new DefaultRedisScript<>(DECREASE_STOCK_LUA, Long.class);

    @Autowired
    private RedisInfrasService redisInfrasService;

    @Autowired
    private TicketDetailDomainService ticketDetailDomainService;

    public boolean AddStockAvailableToCache(Long ticketId) {
        if (ticketId == null) {
            return false;
        }

        int stockAvailable = ticketDetailDomainService.getStockAvailable(ticketId);
        if (stockAvailable < 0) {
            log.info("Set cache stock for id: {} is failed!", ticketId);
            return false;
        }
        String key = getKeyStockItemCache(ticketId);
        redisInfrasService.setInt(key, stockAvailable);
        log.info("Set cache stock for id: {} is successfully!", ticketId);
        return true;
    }

    // Not atomic: concurrent GET-then-SET can oversell.
    public int decreaseStickOrder(Long ticketId, Integer quantity) {
        String keyStockNormal = getKeyStockItemCache(ticketId);
        int stockAvailable = redisInfrasService.getInt(keyStockNormal);

        if(stockAvailable >= quantity) {
            redisInfrasService.setInt(keyStockNormal, stockAvailable - quantity);
            return 1;
        }

        return 0;
    }

    public int decreaseStockCacheByLUA(Long ticketId, Integer quantity) {
        String keyStockLUA = getKeyStockItemCache(ticketId);

        Long result = redisInfrasService.getRedisTemplate()
                .execute(DECREASE_STOCK_SCRIPT, Collections.singletonList(keyStockLUA), quantity);
        log.info("Lua result: {}", result.intValue());
        return result.intValue();
    }

    private String getKeyStockItemCache(Long ticketId) {
        return RedisKeys.stockItem(ticketId);
    }
}
