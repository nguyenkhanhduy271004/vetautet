package com.vetautet.ddd.infrastructure.cache.redis;

import com.vetautet.ddd.domain.port.StockCounterPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.util.Collections;

// Formerly application's StockOrderCacheService (its unused, non-atomic GET-then-SET variant is gone).
@Component
@Slf4j
public class RedisStockCounterAdapter implements StockCounterPort {

    private static final String DECREASE_STOCK_LUA =
            "local stock = tonumber(redis.call('GET', KEYS[1])); "
                    + "if (stock >= tonumber(ARGV[1])) then "
                    + "   redis.call('SET', KEYS[1], stock - tonumber(ARGV[1])); "
                    + "   return 1; "
                    + "end; "
                    + "   return 0; ";

    private static final DefaultRedisScript<Long> DECREASE_STOCK_SCRIPT =
            new DefaultRedisScript<>(DECREASE_STOCK_LUA, Long.class);

    private final RedisInfrasService redisInfrasService;

    public RedisStockCounterAdapter(RedisInfrasService redisInfrasService) {
        this.redisInfrasService = redisInfrasService;
    }

    @Override
    public int decreaseAtomically(Long ticketId, int quantity) {
        Long result = redisInfrasService.getRedisTemplate()
                .execute(DECREASE_STOCK_SCRIPT, Collections.singletonList(RedisKeys.stockItem(ticketId)), quantity);
        log.info("Lua result: {}", result);
        return result == null ? 0 : result.intValue();
    }

    @Override
    public void increase(Long ticketId, int quantity) {
        redisInfrasService.getRedisTemplate().opsForValue().increment(RedisKeys.stockItem(ticketId), quantity);
    }
}
