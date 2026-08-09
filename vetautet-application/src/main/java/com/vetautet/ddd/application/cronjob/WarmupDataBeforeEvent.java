package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Loads stock into Redis before the sale opens. Load-bearing, not a nicety: a ticket class with no
 * key there cannot be sold at all.
 *
 * <p>It fills in <b>missing</b> keys only. Once selling starts Redis is ahead of MySQL - it holds
 * reservations the saga has not settled yet - so overwriting a live counter would hand back
 * tickets that are already spoken for.
 */
@Component
@Slf4j
public class WarmupDataBeforeEvent {

    private final TicketDetailDomainService ticketDetailDomainService;
    private final StockRedisRepository stockRedisRepository;
    private final boolean warmupEnabled;

    public WarmupDataBeforeEvent(TicketDetailDomainService ticketDetailDomainService,
                                 StockRedisRepository stockRedisRepository,
                                 @Value("${vetautet.stock.warmup-enabled:true}") boolean warmupEnabled) {
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.stockRedisRepository = stockRedisRepository;
        this.warmupEnabled = warmupEnabled;
    }

    @PostConstruct
    public void loadDataTicketItemOnce() {
        if (!warmupEnabled) {
            log.info("Stock warm-up disabled");
            return;
        }
        try {
            warmUpMissingStock();
        } catch (Exception e) {
            // Must not stop the application: the periodic run retries, and an instance that is up
            // but not yet warm still beats one that is down.
            log.error("Stock warm-up failed on startup - the scheduled run will retry", e);
        }
    }

    /** Re-checked periodically so a new ticket class, or a key lost to a failover, is picked up. */
    @Scheduled(fixedDelayString = "${vetautet.stock.warmup-interval-ms:60000}")
    public void warmUpMissingStock() {
        if (!warmupEnabled) {
            return;
        }

        List<TicketDetail> sellableItems = ticketDetailDomainService.findSellableItems();
        if (sellableItems == null || sellableItems.isEmpty()) {
            log.debug("No sellable ticket classes to warm up");
            return;
        }

        Map<Long, Integer> missing = new HashMap<>();
        for (TicketDetail item : sellableItems) {
            if (stockRedisRepository.getStock(item.getId()) == null) {
                missing.put(item.getId(), item.getStockAvailable());
            }
        }

        if (missing.isEmpty()) {
            return;
        }
        stockRedisRepository.warmUpStock(missing);
        log.info("Warmed stock for {} ticket classes that had no Redis key", missing.size());
    }
}
