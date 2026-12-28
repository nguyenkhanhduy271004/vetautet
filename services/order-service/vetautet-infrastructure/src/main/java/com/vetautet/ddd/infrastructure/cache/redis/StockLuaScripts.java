package com.vetautet.ddd.infrastructure.cache.redis;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.StaticScriptSource;

import java.util.List;

// Lua keeps check-and-decrement atomic; singleton beans keep the cached SHA1 so Spring can use EVALSHA.
@Configuration
public class StockLuaScripts {

    // Every reservation also writes a hold under its order number. Same script, so a crash can never leave
    // inventory taken without a trace of who took it.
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
            redis.call('HSET', KEYS[3], ARGV[4], ARGV[5])
            return 1
            """;

    // SET NX rollback marker makes release idempotent under Kafka redelivery; returns 0 if already released.
    public static final String RELEASE_STOCK = """
            redis.call('HDEL', KEYS[4], ARGV[3])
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

    // Seat-level counterpart to RESERVE_STOCK/RELEASE_STOCK: same user-quota check and fail-closed
    // codes, but SPOP/SADD on a set of real seat labels instead of DECRBY/INCRBY on a counter.
    // Always returns an array; element 0 is the status code as a string (same codes as above),
    // followed by the assigned seat numbers on success (code "1").
    //
    // KEYS[1] = seat set, KEYS[2] = buyer quota counter (shared with RESERVE_STOCK's key scheme),
    // KEYS[3] = seats-warmed marker, KEYS[4] = reservation holds
    // ARGV[1] = quantity, ARGV[2] = user limit, ARGV[3] = buyer quota TTL seconds,
    // ARGV[4] = order number, ARGV[5] = hold without its seats
    public static final String RESERVE_SEATS = """
            local quantity = tonumber(ARGV[1])
            local userLimit = tonumber(ARGV[2])

            if redis.call('EXISTS', KEYS[1]) == 0 then
                if redis.call('EXISTS', KEYS[3]) == 1 then
                    return {'0'}
                end
                return {'-2'}
            end

            if userLimit > 0 then
                local alreadyBought = tonumber(redis.call('GET', KEYS[2]) or '0')
                if alreadyBought + quantity > userLimit then
                    return {'-1'}
                end
            end

            local seats = redis.call('SPOP', KEYS[1], quantity)
            if #seats < quantity then
                -- Not enough left: SPOP already removed what little there was, so hand it back
                -- before reporting sold-out, or those seats would vanish for no reason.
                for i = 1, #seats do
                    redis.call('SADD', KEYS[1], seats[i])
                end
                return {'0'}
            end

            if userLimit > 0 then
                redis.call('INCRBY', KEYS[2], quantity)
                redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
            end
            redis.call('HSET', KEYS[4], ARGV[4], ARGV[5] .. table.concat(seats, ','))

            local result = {'1'}
            for i = 1, #seats do
                table.insert(result, seats[i])
            end
            return result
            """;

    // User-picked counterpart to RESERVE_SEATS: reserves the exact seat numbers the client asked
    // for (from the seat map UI) instead of a random SPOP. All requested seats are checked with
    // SISMEMBER before any are removed, so a partially-taken request fails closed with none held.
    //
    // KEYS[1] = seat set, KEYS[2] = buyer quota counter, KEYS[3] = seats-warmed marker,
    // KEYS[4] = reservation holds
    // ARGV[1] = quantity, ARGV[2] = user limit, ARGV[3] = buyer quota TTL seconds,
    // ARGV[4] = order number, ARGV[5] = hold without its seats, ARGV[6..] = requested seat numbers
    public static final String RESERVE_SPECIFIC_SEATS = """
            local quantity = tonumber(ARGV[1])
            local userLimit = tonumber(ARGV[2])

            if redis.call('EXISTS', KEYS[1]) == 0 then
                if redis.call('EXISTS', KEYS[3]) == 1 then
                    return {'0'}
                end
                return {'-2'}
            end

            if userLimit > 0 then
                local alreadyBought = tonumber(redis.call('GET', KEYS[2]) or '0')
                if alreadyBought + quantity > userLimit then
                    return {'-1'}
                end
            end

            for i = 1, quantity do
                if redis.call('SISMEMBER', KEYS[1], ARGV[5 + i]) == 0 then
                    return {'0'}
                end
            end

            for i = 1, quantity do
                redis.call('SREM', KEYS[1], ARGV[5 + i])
            end

            if userLimit > 0 then
                redis.call('INCRBY', KEYS[2], quantity)
                redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
            end
            redis.call('HSET', KEYS[4], ARGV[4], ARGV[5] .. table.concat(ARGV, ',', 6))

            local result = {'1'}
            for i = 1, quantity do
                table.insert(result, ARGV[5 + i])
            end
            return result
            """;

    // KEYS[1] = seat set, KEYS[2] = buyer quota counter, KEYS[3] = rollback marker, KEYS[4] = seats-warmed marker,
    // KEYS[5] = reservation holds
    // ARGV[1] = quantity, ARGV[2] = rollback marker TTL seconds, ARGV[3] = order number,
    // ARGV[4..] = seat numbers to return
    // Nothing loaded (Redis lost its data): adding only these seats would look like the whole inventory.
    // The warm-up reads them from MySQL instead, where the order has already let go of them.
    public static final String RELEASE_SEATS = """
            redis.call('HDEL', KEYS[5], ARGV[3])
            if not redis.call('SET', KEYS[3], '1', 'NX', 'EX', ARGV[2]) then
                return 0
            end

            local quantity = tonumber(ARGV[1])
            if redis.call('EXISTS', KEYS[4]) == 1 or redis.call('EXISTS', KEYS[1]) == 1 then
                for i = 1, quantity do
                    redis.call('SADD', KEYS[1], ARGV[3 + i])
                end
            end

            local alreadyBought = tonumber(redis.call('GET', KEYS[2]) or '0')
            if alreadyBought >= quantity then
                redis.call('DECRBY', KEYS[2], quantity)
            end
            return 1
            """;

    // Loads the seats once. A set without a marker was loaded by an older version: only seats that MySQL knows
    // to be held are taken out of it; seats missing from it may be reserved by an order still being saved.
    //
    // KEYS[1] = seat set, KEYS[2] = seats-warmed marker; ARGV = available seat numbers
    public static final String WARM_UP_SEATS = """
            if not redis.call('SET', KEYS[2], '1', 'NX') then
                return 0
            end

            if redis.call('EXISTS', KEYS[1]) == 1 then
                local available = {}
                for i = 1, #ARGV do
                    available[ARGV[i]] = true
                end
                for _, seat in ipairs(redis.call('SMEMBERS', KEYS[1])) do
                    if not available[seat] then
                        redis.call('SREM', KEYS[1], seat)
                    end
                end
                return 1
            end

            for i = 1, #ARGV do
                redis.call('SADD', KEYS[1], ARGV[i])
            end
            return 1
            """;

    // Seat-numbered items sell from the seat set and never touch the counter, so the set is their stock.
    //
    // KEYS[1] = seat set, KEYS[2] = seats-warmed marker, KEYS[3] = stock counter
    public static final String LIVE_STOCK = """
            if redis.call('EXISTS', KEYS[2]) == 1 or redis.call('EXISTS', KEYS[1]) == 1 then
                return redis.call('SCARD', KEYS[1])
            end
            local stock = redis.call('GET', KEYS[3])
            return stock and tonumber(stock)
            """;

    @Bean("reserveSeatsScript")
    public DefaultRedisScript<List> reserveSeatsScript() {
        DefaultRedisScript<List> script = new DefaultRedisScript<>();
        script.setScriptSource(new StaticScriptSource(RESERVE_SEATS));
        script.setResultType(List.class);
        return script;
    }

    @Bean("reserveSpecificSeatsScript")
    public DefaultRedisScript<List> reserveSpecificSeatsScript() {
        DefaultRedisScript<List> script = new DefaultRedisScript<>();
        script.setScriptSource(new StaticScriptSource(RESERVE_SPECIFIC_SEATS));
        script.setResultType(List.class);
        return script;
    }

    @Bean("releaseSeatsScript")
    public DefaultRedisScript<Long> releaseSeatsScript() {
        DefaultRedisScript<Long> script = new DefaultRedisScript<>();
        script.setScriptSource(new StaticScriptSource(RELEASE_SEATS));
        script.setResultType(Long.class);
        return script;
    }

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
