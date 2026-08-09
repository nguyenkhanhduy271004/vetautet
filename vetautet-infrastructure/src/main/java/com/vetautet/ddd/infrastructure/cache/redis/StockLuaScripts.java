package com.vetautet.ddd.infrastructure.cache.redis;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.StaticScriptSource;

/**
 * Lua scripts guarding stock, published as singleton beans.
 *
 * <p>Singletons matter: {@link DefaultRedisScript} caches the script SHA1 on construction so
 * Spring can send {@code EVALSHA}. Building a new instance per request throws that away and ships
 * the whole script text on every order - on the hottest path in the system.
 *
 * <p>Lua matters because checking stock and decrementing it must be indivisible. A GET followed
 * by a SET leaves a gap in which thousands of concurrent requests all read the same value and all
 * conclude a ticket is available.
 */
@Configuration
public class StockLuaScripts {

    /**
     * KEYS: stock, buyer quota. ARGV: quantity, per-user cap (0 = unlimited), quota TTL.
     * Returns 1 reserved, 0 sold out, -1 over the cap, -2 stock key missing.
     *
     * <p>-2 is distinct from 0 on purpose: a missing key means the warm-up never ran. Treating
     * that as "0 stock" would deny every customer, and as "unlimited" would oversell the train.
     */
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

    /**
     * KEYS: stock, buyer quota, rollback marker. ARGV: quantity, marker TTL.
     * Returns 1 released, 0 already released.
     *
     * <p>The {@code SET NX} marker is what makes this safe under Kafka at-least-once delivery -
     * without it a replayed compensation would add the tickets back twice. The quota is only
     * decremented when positive, so an expired key cannot go negative.
     */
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
