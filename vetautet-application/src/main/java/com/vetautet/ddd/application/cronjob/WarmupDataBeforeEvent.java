package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.SeatSqlMapper;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Fills missing keys only: Redis holds unsettled reservations, so overwriting a live counter would oversell. */
@Component
@Slf4j
public class WarmupDataBeforeEvent {

    private final TicketDetailDomainService ticketDetailDomainService;
    private final StockRedisRepository stockRedisRepository;
    private final SeatSqlMapper seatSqlMapper;
    private final boolean warmupEnabled;

    public WarmupDataBeforeEvent(TicketDetailDomainService ticketDetailDomainService,
                                 StockRedisRepository stockRedisRepository,
                                 SeatSqlMapper seatSqlMapper,
                                 @Value("${vetautet.stock.warmup-enabled:true}") boolean warmupEnabled) {
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.stockRedisRepository = stockRedisRepository;
        this.seatSqlMapper = seatSqlMapper;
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
            log.error("Stock warm-up failed on startup - the scheduled run will retry", e);
        }
    }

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
        int warmedSeatClasses = 0;
        for (TicketDetail item : sellableItems) {
            if (stockRedisRepository.getStock(item.getId()) == null) {
                missing.put(item.getId(), item.getStockAvailable());
            }
            // Trip-linked items also need their seat SET warmed - same "missing keys only" rule,
            // via seatSetExists rather than getStock (the two keys are independent).
            if (item.getTripId() != null && !stockRedisRepository.seatSetExists(item.getId())) {
                List<String> availableSeats = seatSqlMapper.findAvailableSeatNumbers(item.getId());
                if (!availableSeats.isEmpty()) {
                    stockRedisRepository.warmUpSeats(item.getId(), availableSeats);
                    warmedSeatClasses++;
                }
            }
        }

        if (warmedSeatClasses > 0) {
            log.info("Warmed seat sets for {} trip-linked ticket classes", warmedSeatClasses);
        }

        if (missing.isEmpty()) {
            return;
        }
        stockRedisRepository.warmUpStock(missing);
        log.info("Warmed stock for {} ticket classes that had no Redis key", missing.size());
    }
}
