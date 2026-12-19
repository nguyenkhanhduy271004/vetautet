package com.vetautet.ddd.infrastructure.cache.redis;

import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.model.valueobject.StockReserveResult;
import com.vetautet.ddd.domain.model.valueobject.SeatReserveResult;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

// StringRedisTemplate, not the JSON template: DECRBY and the Lua scripts need plain integers, not JSON-quoted values.
@Repository
@Slf4j
public class StockRedisRepository implements StockReservationPort {

    private final StringRedisTemplate stringRedisTemplate;
    private final DefaultRedisScript<Long> reserveStockScript;
    private final DefaultRedisScript<Long> releaseStockScript;
    private final DefaultRedisScript<List> reserveSeatsScript;
    private final DefaultRedisScript<List> reserveSpecificSeatsScript;
    private final DefaultRedisScript<Long> releaseSeatsScript;
    private final long buyerQuotaTtlSeconds;
    private final long rollbackMarkerTtlSeconds;

    public StockRedisRepository(StringRedisTemplate stringRedisTemplate,
                                @Qualifier("reserveStockScript") DefaultRedisScript<Long> reserveStockScript,
                                @Qualifier("releaseStockScript") DefaultRedisScript<Long> releaseStockScript,
                                @Qualifier("reserveSeatsScript") DefaultRedisScript<List> reserveSeatsScript,
                                @Qualifier("reserveSpecificSeatsScript") DefaultRedisScript<List> reserveSpecificSeatsScript,
                                @Qualifier("releaseSeatsScript") DefaultRedisScript<Long> releaseSeatsScript,
                                @Value("${vetautet.stock.buyer-quota-ttl-seconds:604800}") long buyerQuotaTtlSeconds,
                                @Value("${vetautet.stock.rollback-marker-ttl-seconds:604800}") long rollbackMarkerTtlSeconds) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.reserveStockScript = reserveStockScript;
        this.releaseStockScript = releaseStockScript;
        this.reserveSeatsScript = reserveSeatsScript;
        this.reserveSpecificSeatsScript = reserveSpecificSeatsScript;
        this.releaseSeatsScript = releaseSeatsScript;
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

    // Seat-level reservation for trip-linked ticket_items: same quota/fail-closed semantics as
    // reserve(), but assigns real seat numbers atomically via SPOP instead of decrementing a counter.
    public SeatReserveResult reserveSeats(Long ticketItemId, Long userId, int quantity, int userLimit) {
        List<String> keys = Arrays.asList(
                RedisKeys.seatSet(ticketItemId),
                RedisKeys.buyerQuota(ticketItemId, userId));

        List<?> raw = stringRedisTemplate.execute(
                reserveSeatsScript,
                keys,
                String.valueOf(quantity),
                String.valueOf(userLimit),
                String.valueOf(buyerQuotaTtlSeconds));

        if (raw == null || raw.isEmpty()) {
            log.error("Reserve-seats script returned empty/null for item {} (user {}) - treating as sold out",
                    ticketItemId, userId);
            return new SeatReserveResult(StockReserveResult.SOLD_OUT, List.of());
        }

        StockReserveResult status = StockReserveResult.fromCode(Long.parseLong(String.valueOf(raw.get(0))));
        if (!status.isSuccess()) {
            log.info("Seat reservation refused for item {} (user {}, qty {}) - {}",
                    ticketItemId, userId, quantity, status);
            return new SeatReserveResult(status, List.of());
        }

        List<String> seatNumbers = new ArrayList<>(raw.size() - 1);
        for (int i = 1; i < raw.size(); i++) {
            seatNumbers.add(String.valueOf(raw.get(i)));
        }
        log.debug("Reserved seats {} of item {} for user {}", seatNumbers, ticketItemId, userId);
        return new SeatReserveResult(StockReserveResult.RESERVED, seatNumbers);
    }

    // User-picked counterpart to reserveSeats(): reserves exactly the seat numbers requested
    // (from the seat map UI) instead of random SPOP ones. Fails closed - and reserves nothing -
    // if any requested seat is no longer available.
    public SeatReserveResult reserveSpecificSeats(Long ticketItemId, Long userId, List<String> seatNumbers, int userLimit) {
        List<String> keys = Arrays.asList(
                RedisKeys.seatSet(ticketItemId),
                RedisKeys.buyerQuota(ticketItemId, userId));

        List<String> args = new ArrayList<>(seatNumbers.size() + 3);
        args.add(String.valueOf(seatNumbers.size()));
        args.add(String.valueOf(userLimit));
        args.add(String.valueOf(buyerQuotaTtlSeconds));
        args.addAll(seatNumbers);

        List<?> raw = stringRedisTemplate.execute(reserveSpecificSeatsScript, keys, args.toArray(new String[0]));

        if (raw == null || raw.isEmpty()) {
            log.error("Reserve-specific-seats script returned empty/null for item {} (user {}) - treating as sold out",
                    ticketItemId, userId);
            return new SeatReserveResult(StockReserveResult.SOLD_OUT, List.of());
        }

        StockReserveResult status = StockReserveResult.fromCode(Long.parseLong(String.valueOf(raw.get(0))));
        if (!status.isSuccess()) {
            log.info("Specific seat reservation refused for item {} (user {}, seats {}) - {}",
                    ticketItemId, userId, seatNumbers, status);
            return new SeatReserveResult(status, List.of());
        }

        log.debug("Reserved requested seats {} of item {} for user {}", seatNumbers, ticketItemId, userId);
        return new SeatReserveResult(StockReserveResult.RESERVED, seatNumbers);
    }

    // Live view of which seats are still free - backs the seat map UI (findByTicketItemId gives
    // the static seat layout; this gives the current availability to overlay on it).
    public Set<String> getAvailableSeatNumbers(Long ticketItemId) {
        Set<String> members = stringRedisTemplate.opsForSet().members(RedisKeys.seatSet(ticketItemId));
        return members == null ? Set.of() : members;
    }

    public boolean releaseSeats(Long ticketItemId, Long userId, List<String> seatNumbers, String orderNumber) {
        List<String> keys = Arrays.asList(
                RedisKeys.seatSet(ticketItemId),
                RedisKeys.buyerQuota(ticketItemId, userId),
                RedisKeys.seatReserveRollback(ticketItemId, orderNumber));

        List<String> args = new ArrayList<>(seatNumbers.size() + 2);
        args.add(String.valueOf(seatNumbers.size()));
        args.add(String.valueOf(rollbackMarkerTtlSeconds));
        args.addAll(seatNumbers);

        Long code = stringRedisTemplate.execute(releaseSeatsScript, keys, args.toArray(new String[0]));

        boolean released = code != null && code == 1L;
        if (released) {
            log.info("Returned seats {} of item {} to Redis for order {}", seatNumbers, ticketItemId, orderNumber);
        } else {
            log.info("Redis seats for order {} were already released - skipping", orderNumber);
        }
        return released;
    }

    // Fills the seat set only if it doesn't exist yet - same "missing keys only" rule as
    // warmUpStock, so a live sale's already-popped seats are never handed back by a restart.
    public void warmUpSeats(Long ticketItemId, List<String> availableSeatNumbers) {
        if (availableSeatNumbers == null || availableSeatNumbers.isEmpty()) {
            return;
        }
        stringRedisTemplate.opsForSet().add(
                RedisKeys.seatSet(ticketItemId), availableSeatNumbers.toArray(new String[0]));
    }

    public boolean seatSetExists(Long ticketItemId) {
        return Boolean.TRUE.equals(stringRedisTemplate.hasKey(RedisKeys.seatSet(ticketItemId)));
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
