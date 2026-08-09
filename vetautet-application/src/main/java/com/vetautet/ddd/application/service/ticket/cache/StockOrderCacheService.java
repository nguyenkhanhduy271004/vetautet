package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.RedisInfrasService;
import com.vetautet.ddd.infrastructure.cache.redis.RedisKeys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.util.Collections;

/**
 * Stock cache behind the original /order endpoints. Behaviour unchanged; two things tightened
 * underneath: the Lua script is a constant instead of a new {@link DefaultRedisScript} per call
 * (so Spring can send {@code EVALSHA} instead of the whole script text on every order), and keys
 * come from {@link RedisKeys} so this and the saga flow share one stock counter.
 */
@Service
@Slf4j
public class StockOrderCacheService {

    /**
     * Kept exactly as it was, including its behaviour when the key is missing (comparing against
     * a nil raises a Lua error). The newer reserve script handles that case explicitly and also
     * enforces the per-user cap - that is the one the saga booking flow uses.
     */
    private static final String DECREASE_STOCK_LUA =
            "local stock = tonumber(redis.call('GET', KEYS[1])); "
                    + "if (stock >= tonumber(ARGV[1])) then "
                    + "   redis.call('SET', KEYS[1], stock - tonumber(ARGV[1])); "
                    + "   return 1; "
                    + "end; "
                    + "   return 0; ";

    /** One instance, one SHA1, reused for the life of the process. */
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

    /**
     * The read-then-write variant, kept for comparison. Not safe under concurrency: between the
     * GET and the SET, other requests read the same value and all conclude there is stock left.
     */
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
