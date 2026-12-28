package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.model.order.CheckInResult;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/** The check at the gate: a ticket lets one person on one train, once. */
@Service
public class TicketCheckService {

    private final OrderDomainService orders;
    private final TicketDetailDomainService ticketItems;
    private final TrainTripDomainService trips;
    private final TicketChangeWriter ticketChanges;
    private final Duration opensBefore;

    public TicketCheckService(OrderDomainService orders,
                              TicketDetailDomainService ticketItems,
                              TrainTripDomainService trips,
                              TicketChangeWriter ticketChanges,
                              @Value("${vetautet.check-in.opens-hours-before:24}") long opensHoursBefore) {
        this.orders = orders;
        this.ticketItems = ticketItems;
        this.trips = trips;
        this.ticketChanges = ticketChanges;
        this.opensBefore = Duration.ofHours(opensHoursBefore);
    }

    /**
     * @param position the ticket within the order, from 1
     * @param markUsed false only looks; true lets the passenger board, which works once
     */
    public CheckInResult check(String orderNumber, int position, boolean markUsed) {
        TicketOrder order = OrderNumber.isValid(orderNumber) ? orders.findByOrderNumber(orderNumber) : null;
        List<TicketOrderItem> items = order == null ? List.of() : orders.findItems(orderNumber);
        if (position < 1 || position > items.size()) {
            return new CheckInResult("TICKET_UNKNOWN", null, null, null, null);
        }
        TicketOrderItem ticket = items.get(position - 1);
        TicketDetail ticketItem = ticketItems.getTicketDetailById(order.getTicketItemId());
        TripRouteInfo trip = ticketItem == null ? null : trips.getTripRouteInfo(ticketItem.getTripId());

        String failure = problemWith(order, ticket, trip);
        if (failure == null && markUsed && !ticketChanges.markUsed(orderNumber, ticket.getId())) {
            // Two gates scanned it at the same moment, or it was returned just now: look again at what it is.
            TicketOrderItem now = orders.findItems(orderNumber).get(position - 1);
            return result(now.getUsedAt() != null ? "TICKET_USED" : "TICKET_RETURNED", order, now, trip);
        }
        return result(failure, order, ticket, trip);
    }

    private String problemWith(TicketOrder order, TicketOrderItem ticket, TripRouteInfo trip) {
        if (!ticket.isActive()) {
            return "TICKET_RETURNED";
        }
        if (order.statusEnum() != OrderStatus.COMPLETED) {
            return "ORDER_NOT_VALID";
        }
        if (ticket.getUsedAt() != null) {
            return "TICKET_USED";
        }
        if (ticket.getExchangedTo() != null) {
            return "EXCHANGE_PENDING";
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime departure = trip == null ? ticket.getDepartureTime() : trip.getDepartureTime();
        if (departure != null && now.isBefore(departure.minus(opensBefore))) {
            return "TOO_EARLY";
        }
        if (trip != null && now.isAfter(trip.getArrivalTime())) {
            return "TRIP_OVER";
        }
        return null;
    }

    private static CheckInResult result(String failure, TicketOrder order, TicketOrderItem ticket, TripRouteInfo trip) {
        return new CheckInResult(failure, order.statusEnum().name(), trip == null ? null : trip.getTrainName(), ticket.getUsedAt(), ticket);
    }
}
