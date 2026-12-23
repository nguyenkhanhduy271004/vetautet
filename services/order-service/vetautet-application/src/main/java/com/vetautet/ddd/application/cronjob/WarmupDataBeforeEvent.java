package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.repository.SeatRepository;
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
    private final StockReservationPort stockReservation;
    private final SeatRepository seatRepository;
    private final boolean warmupEnabled;

    public WarmupDataBeforeEvent(TicketDetailDomainService ticketDetailDomainService,
                                 StockReservationPort stockReservation,
                                 SeatRepository seatRepository,
                                 @Value("${vetautet.stock.warmup-enabled:true}") boolean warmupEnabled) {
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.stockReservation = stockReservation;
        this.seatRepository = seatRepository;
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
            if (stockReservation.getStock(item.getId()) == null) {
                missing.put(item.getId(), item.getStockAvailable());
            }
            // Trip-linked items also need their seat SET warmed - same "missing keys only" rule,
            // via seatSetExists rather than getStock (the two keys are independent).
            if (item.getTripId() != null && !stockReservation.seatSetExists(item.getId())) {
                List<String> availableSeats = seatRepository.findAvailableSeatNumbers(item.getId());
                if (!availableSeats.isEmpty()) {
                    stockReservation.warmUpSeats(item.getId(), availableSeats);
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
        stockReservation.warmUpStock(missing);
        log.info("Warmed stock for {} ticket classes that had no Redis key", missing.size());
    }
}
