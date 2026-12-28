package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.port.StockReservationPort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Objects;

// Shared by every path that returns reserved inventory after the order row already exists
// (payment timeout, saga compensation) - NOT by OrderAppServiceImpl's own pre-persist failure
// path, which already holds the just-reserved seat numbers in memory and releases them directly.
// Trip-linked ticket_items release real seats (read back from the persisted order items); every
// other ticket_item keeps releasing the plain aggregate counter, exactly as before.
@Component
@Slf4j
public class StockReleaseCoordinator {

    private final TicketDetailDomainService ticketDetailDomainService;
    private final OrderDomainService orderDomainService;
    private final StockReservationPort stockReservation;

    public StockReleaseCoordinator(TicketDetailDomainService ticketDetailDomainService,
                                   OrderDomainService orderDomainService,
                                   StockReservationPort stockReservation) {
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.orderDomainService = orderDomainService;
        this.stockReservation = stockReservation;
    }

    public void release(Long ticketItemId, Long userId, int quantity, String orderNumber) {
        TicketDetail ticketItem = ticketDetailDomainService.getTicketDetailById(ticketItemId);
        if (ticketItem != null && ticketItem.getTripId() != null) {
            List<String> seatNumbers = orderDomainService.findItems(orderNumber).stream()
                    .filter(TicketOrderItem::isActive) // tickets returned one by one gave their seats back then
                    .map(TicketOrderItem::getSeatNumber)
                    .filter(Objects::nonNull)
                    .toList();
            if (!seatNumbers.isEmpty()) {
                stockReservation.releaseSeats(ticketItemId, userId, seatNumbers, orderNumber);
                return;
            }
            log.error("Trip-linked ticket_item {} for order {} has no persisted seat numbers to "
                    + "release - falling back to the counter path", ticketItemId, orderNumber);
        }
        stockReservation.release(ticketItemId, userId, quantity, orderNumber);
    }
}
