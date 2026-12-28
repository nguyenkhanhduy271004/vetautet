package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.valueobject.ReservationHold;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Gives back inventory reserved by a server that died before saving the order: with no order row, nothing
 * else would ever expire it. Safe on several servers at once, a release happens once per order number.
 */
@Component
@Slf4j
public class AbandonedReservationJob {

    private final TicketDetailDomainService ticketDetailDomainService;
    private final StockReservationPort stockReservation;
    private final OrderDomainService orderDomainService;
    private final Duration grace;

    public AbandonedReservationJob(TicketDetailDomainService ticketDetailDomainService,
                                   StockReservationPort stockReservation,
                                   OrderDomainService orderDomainService,
                                   @Value("${vetautet.stock.hold-grace-seconds:300}") long graceSeconds) {
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.stockReservation = stockReservation;
        this.orderDomainService = orderDomainService;
        this.grace = Duration.ofSeconds(graceSeconds);
    }

    @Scheduled(fixedDelayString = "${vetautet.stock.hold-sweep-interval-ms:60000}")
    public void releaseAbandonedReservations() {
        for (TicketDetail item : ticketDetailDomainService.findSellableItems()) {
            for (ReservationHold hold : stockReservation.findHoldsOlderThan(item.getId(), grace)) {
                try {
                    settle(item.getId(), hold);
                } catch (Exception e) {
                    log.error("Could not settle the hold of order {} - will retry", hold.orderNumber(), e);
                }
            }
        }
    }

    private void settle(Long ticketItemId, ReservationHold hold) {
        if (orderDomainService.findByOrderNumber(hold.orderNumber()) != null) {
            stockReservation.confirmHold(ticketItemId, hold.orderNumber());
            return;
        }
        log.warn("Order {} was never saved - returning {} ticket(s) of item {}",
                hold.orderNumber(), hold.quantity(), ticketItemId);
        if (hold.seatNumbers().isEmpty()) {
            stockReservation.release(ticketItemId, hold.userId(), hold.quantity(), hold.orderNumber());
        } else {
            stockReservation.releaseSeats(ticketItemId, hold.userId(), hold.seatNumbers(), hold.orderNumber());
        }
    }
}
