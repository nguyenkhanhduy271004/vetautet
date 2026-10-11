package com.vetautet.ddd.infrastructure.cache.redis;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.StaticScriptSource;

// Lua keeps check-and-decrement atomic; singleton beans keep the cached SHA1 so Spring can use EVALSHA.
@Configuration
public class StockLuaScripts {

    // Returns 1 reserved, 0 sold out, -1 over user cap, -2 stock key missing (not warmed; must not be read as 0 or unlimited).
    public static final String RESERVE_STOCK = """
            local stock = redis.call('GET', KEYS[1])
            if not stock then
                return -2
            end
            stock = tonumber(stock)
            local quantity = tonumber(ARGV[1])
            local userLimit = tonumber(ARGV[2])

            if userLimit > 0 then
                local alreadyBought = tonumber(redis.call('GET', KEYS[2]) or '0')
                if alreadyBought + quantity > userLimit then
                    return -1
                end
            end

            if stock < quantity then
                return 0
            end

            redis.call('DECRBY', KEYS[1], quantity)
            if userLimit > 0 then
                redis.call('INCRBY', KEYS[2], quantity)
                redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
            end
            return 1
            """;

    // SET NX rollback marker makes release idempotent under Kafka redelivery; returns 0 if already released.
    public static final String RELEASE_STOCK = """
            if not redis.call('SET', KEYS[3], '1', 'NX', 'EX', ARGV[2]) then
                return 0
            end

            local quantity = tonumber(ARGV[1])
            redis.call('INCRBY', KEYS[1], quantity)

            local alreadyBought = tonumber(redis.call('GET', KEYS[2]) or '0')
            if alreadyBought >= quantity then
                redis.call('DECRBY', KEYS[2], quantity)
            end
            return 1
            """;

    @Bean("reserveStockScript")
    public DefaultRedisScript<Long> reserveStockScript() {
        DefaultRedisScript<Long> script = new DefaultRedisScript<>();
        script.setScriptSource(new StaticScriptSource(RESERVE_STOCK));
        script.setResultType(Long.class);
        return script;
    }

    @Bean("releaseStockScript")
    public DefaultRedisScript<Long> releaseStockScript() {
        DefaultRedisScript<Long> script = new DefaultRedisScript<>();
        script.setScriptSource(new StaticScriptSource(RELEASE_STOCK));
        script.setResultType(Long.class);
        return script;
    }
}
