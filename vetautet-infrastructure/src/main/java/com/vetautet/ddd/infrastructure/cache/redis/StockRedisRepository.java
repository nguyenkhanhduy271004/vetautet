package com.vetautet.ddd.infrastructure.cache.redis;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

// StringRedisTemplate, not the JSON template: DECRBY and the Lua scripts need plain integers, not JSON-quoted values.
@Repository
@Slf4j
public class StockRedisRepository {

    private final StringRedisTemplate stringRedisTemplate;
    private final DefaultRedisScript<Long> reserveStockScript;
    private final DefaultRedisScript<Long> releaseStockScript;
    private final long buyerQuotaTtlSeconds;
    private final long rollbackMarkerTtlSeconds;

    public StockRedisRepository(StringRedisTemplate stringRedisTemplate,
                                @Qualifier("reserveStockScript") DefaultRedisScript<Long> reserveStockScript,
                                @Qualifier("releaseStockScript") DefaultRedisScript<Long> releaseStockScript,
                                @Value("${vetautet.stock.buyer-quota-ttl-seconds:604800}") long buyerQuotaTtlSeconds,
                                @Value("${vetautet.stock.rollback-marker-ttl-seconds:604800}") long rollbackMarkerTtlSeconds) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.reserveStockScript = reserveStockScript;
        this.releaseStockScript = releaseStockScript;
        this.buyerQuotaTtlSeconds = buyerQuotaTtlSeconds;
        this.rollbackMarkerTtlSeconds = rollbackMarkerTtlSeconds;
    }

    public StockReserveResult reserve(Long ticketItemId, Long userId, int quantity, int userLimit) {
        List<String> keys = Arrays.asList(
                RedisKeys.stockItem(ticketItemId),
                RedisKeys.buyerQuota(ticketItemId, userId));

        Long code = stringRedisTemplate.execute(
                reserveStockScript,
                keys,
                String.valueOf(quantity),
                String.valueOf(userLimit),
                String.valueOf(buyerQuotaTtlSeconds));

        if (code == null) {
            // Fail closed: refusing a sale is recoverable, overselling is not.
            log.error("Reserve script returned null for item {} (user {}) - treating as sold out",
                    ticketItemId, userId);
            return StockReserveResult.SOLD_OUT;
        }

        StockReserveResult result = StockReserveResult.fromCode(code);
        if (result.isSuccess()) {
            log.debug("Reserved {} ticket(s) of item {} for user {}", quantity, ticketItemId, userId);
        } else {
            log.info("Reservation refused for item {} (user {}, qty {}) - {}",
                    ticketItemId, userId, quantity, result);
        }
        return result;
    }

    public boolean release(Long ticketItemId, Long userId, int quantity, String orderNumber) {
        List<String> keys = Arrays.asList(
                RedisKeys.stockItem(ticketItemId),
                RedisKeys.buyerQuota(ticketItemId, userId),
                RedisKeys.reserveRollback(ticketItemId, orderNumber));

        Long code = stringRedisTemplate.execute(
                releaseStockScript,
                keys,
                String.valueOf(quantity),
                String.valueOf(rollbackMarkerTtlSeconds));

        boolean released = code != null && code == 1L;
        if (released) {
            log.info("Returned {} ticket(s) of item {} to Redis for order {}",
                    quantity, ticketItemId, orderNumber);
        } else {
            log.info("Redis stock for order {} was already released - skipping", orderNumber);
        }
        return released;
    }

    public void setStock(Long ticketItemId, int stockAvailable) {
        stringRedisTemplate.opsForValue().set(RedisKeys.stockItem(ticketItemId), String.valueOf(stockAvailable));
        log.info("Set Redis stock for item {} to {}", ticketItemId, stockAvailable);
    }

    public Integer getStock(Long ticketItemId) {
        String value = stringRedisTemplate.opsForValue().get(RedisKeys.stockItem(ticketItemId));
        return value == null ? null : Integer.valueOf(value);
    }

    public void warmUpStock(Map<Long, Integer> stockByTicketItemId) {
        if (stockByTicketItemId == null || stockByTicketItemId.isEmpty()) {
            return;
        }
        stringRedisTemplate.executePipelined((RedisCallback<Object>) connection -> {
            stockByTicketItemId.forEach((ticketItemId, stock) -> connection.stringCommands().set(
                    RedisKeys.stockItem(ticketItemId).getBytes(StandardCharsets.UTF_8),
                    String.valueOf(stock).getBytes(StandardCharsets.UTF_8)));
            return null;
        });
        log.info("Warmed stock into Redis for {} ticket classes", stockByTicketItemId.size());
    }
}
