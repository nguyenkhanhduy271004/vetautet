package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.application.service.trip.TripOrderWriter;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.DepartingOrder;
import com.vetautet.ddd.domain.repository.TripAdminRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;

/** Closes and refunds the orders of cancelled trips, and reminds travellers the day before they leave. */
@Component
@Slf4j
public class TripOrderJob {

    private static final int BATCH = 100;
    private static final Duration REMIND_BEFORE = Duration.ofHours(24);
    /** Too late to be of any use, e.g. after the server was down for a while. */
    private static final Duration LATEST_REMINDER = Duration.ofHours(1);

    private final TripAdminRepository trips;
    private final OrderDomainService orders;
    private final OrderPaymentTimeoutService timeouts;
    private final TripOrderWriter writer;

    public TripOrderJob(TripAdminRepository trips, OrderDomainService orders,
                        OrderPaymentTimeoutService timeouts, TripOrderWriter writer) {
        this.trips = trips;
        this.orders = orders;
        this.timeouts = timeouts;
        this.writer = writer;
    }

    /** An order keeps showing up here until it holds no seat any more, so nothing is forgotten. */
    @Scheduled(fixedDelayString = "${vetautet.trip.cancellation-interval-ms:10000}")
    public void closeOrdersOfCancelledTrips() {
        for (String orderNumber : trips.findOrdersOnCancelledTrips(BATCH)) {
            try {
                TicketOrder order = orders.findByOrderNumber(orderNumber);
                if (order.statusEnum() == OrderStatus.CREATED) {
                    timeouts.expireNow(orderNumber);
                } else if (order.statusEnum() == OrderStatus.COMPLETED) {
                    writer.refundInFull(order);
                    log.info("Order {} refunded in full - its trip was cancelled", orderNumber);
                }
                // Anything else is between payment and ticket: it is COMPLETED or closed within seconds.
            } catch (RuntimeException e) {
                log.error("Order {} of a cancelled trip could not be closed yet - will retry", orderNumber, e);
            }
        }
    }

    @Scheduled(fixedDelayString = "${vetautet.trip.reminder-interval-ms:300000}")
    public void remindTravellers() {
        LocalDateTime now = LocalDateTime.now();
        for (DepartingOrder departing : trips.findOrdersToRemind(now.plus(LATEST_REMINDER), now.plus(REMIND_BEFORE), BATCH)) {
            try {
                TicketOrder order = orders.findByOrderNumber(departing.getOrderNumber());
                if (order.statusEnum() != OrderStatus.COMPLETED) {
                    continue;
                }
                if (order.getOrderDate().isAfter(departing.getDepartureTime().minus(REMIND_BEFORE))) {
                    trips.markReminded(order.getOrderNumber()); // bought today: the ticket email is reminder enough
                } else {
                    writer.remind(order);
                }
            } catch (RuntimeException e) {
                log.error("Could not remind the traveller of order {} - will retry", departing.getOrderNumber(), e);
            }
        }
    }
}
