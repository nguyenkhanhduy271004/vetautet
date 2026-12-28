package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.model.order.ExchangeQuote;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.PassengerType;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.RefundPolicy;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Moves tickets to another train on the same route. The new seats are an ordinary order that costs the fee and the
 * price difference; the old tickets are locked until it is paid and closed once it is complete. When it expires they
 * are simply valid again.
 */
@Service
public class TicketExchangeService {

    private final OrderDomainService orders;
    private final TicketDetailDomainService ticketItems;
    private final TrainTripDomainService trips;
    private final PromotionRepository promotions;
    private final RefundPolicy policy;
    private final OrderAppService orderAppService;
    private final ShippingDomainService shipping;

    public TicketExchangeService(OrderDomainService orders,
                                 TicketDetailDomainService ticketItems,
                                 TrainTripDomainService trips,
                                 PromotionRepository promotions,
                                 RefundPolicy policy,
                                 OrderAppService orderAppService,
                                 ShippingDomainService shipping) {
        this.orders = orders;
        this.ticketItems = ticketItems;
        this.trips = trips;
        this.promotions = promotions;
        this.policy = policy;
        this.orderAppService = orderAppService;
        this.shipping = shipping;
    }

    /** @param tickets positions within the order, from 1; empty = all that are left */
    public ExchangeQuote quote(String orderNumber, Long userId, List<Integer> tickets, Long newTicketItemId) {
        Plan plan = plan(orderNumber, userId, tickets, newTicketItemId);
        if (plan.failureCode() != null) {
            return ExchangeQuote.rejected(plan.failureCode());
        }
        BigDecimal difference = BigDecimal.ZERO;
        long regularPrice = plan.newItem().getPriceFlash();
        RunningSale sale = promotions.findAvailableSales(List.of(newTicketItemId), LocalDateTime.now(), plan.items().size())
                .get(newTicketItemId);
        for (TicketOrderItem item : plan.items()) {
            long price = PassengerType.of(item.getPassengerType()).price(regularPrice, sale == null ? null : sale.getSalePrice());
            difference = difference.add(BigDecimal.valueOf(price).subtract(item.getTicketPrice()).max(BigDecimal.ZERO));
        }
        BigDecimal fee = BigDecimal.valueOf(RefundPolicy.EXCHANGE_FEE * plan.items().size());
        return new ExchangeQuote(true, null, fee, difference);
    }

    /**
     * @param seatNumbers one per ticket, or empty to have seats assigned
     * @param expectedTotal what the customer was shown; a higher amount is refused with PRICE_CHANGED
     */
    public PlaceOrderResult exchange(String orderNumber, Long userId, List<Integer> tickets, Long newTicketItemId,
                                     List<String> seatNumbers, long expectedTotal, String idempotencyKey) {
        Plan plan = plan(orderNumber, userId, tickets, newTicketItemId);
        if (plan.failureCode() != null) {
            return PlaceOrderResult.rejected(plan.failureCode(), "These tickets cannot be exchanged");
        }
        List<TicketOrderItem> items = plan.items();
        if (!seatNumbers.isEmpty() && seatNumbers.size() != items.size()) {
            return PlaceOrderResult.rejected("INVALID_REQUEST", "Pick one seat per ticket");
        }
        List<PlaceOrderCommand.PassengerCommand> passengers = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            TicketOrderItem item = items.get(i);
            passengers.add(new PlaceOrderCommand.PassengerCommand()
                    .setPassengerName(item.getPassengerName())
                    .setPassengerId(item.getPassengerId())
                    .setPassengerType(item.getPassengerType())
                    .setDepartureStation(item.getDepartureStation())
                    .setArrivalStation(item.getArrivalStation())
                    .setSeatClass(plan.newItem().getSeatClass())
                    .setSeatNumber(seatNumbers.isEmpty() ? null : seatNumbers.get(i)));
        }
        ShippingOrder sentTo = shipping.findByOrderNumber(orderNumber);
        return orderAppService.placeOrder(new PlaceOrderCommand()
                .setUserId(userId)
                .setTicketItemId(newTicketItemId)
                .setQuantity(items.size())
                .setPassengers(passengers)
                .setExpectedTotal(expectedTotal)
                .setIdempotencyKey(idempotencyKey)
                .setRecipientName(sentTo == null ? null : sentTo.getRecipientName())
                .setRecipientContact(sentTo == null ? null : sentTo.getRecipientContact())
                .setTerminalId(plan.order().getTerminalId())
                .setOrderNotes(plan.order().getOrderNotes())
                .setExchange(new PlaceOrderCommand.Exchange(orderNumber,
                        items.stream().map(TicketOrderItem::getId).toList(),
                        items.stream().map(TicketOrderItem::getTicketPrice).toList(),
                        RefundPolicy.EXCHANGE_FEE)));
    }

    private record Plan(String failureCode, TicketOrder order, TicketDetail newItem, List<TicketOrderItem> items) {
        static Plan rejected(String failureCode) {
            return new Plan(failureCode, null, null, List.of());
        }
    }

    private Plan plan(String orderNumber, Long userId, List<Integer> tickets, Long newTicketItemId) {
        TicketOrder order = OrderNumber.isValid(orderNumber) ? orders.findByOrderNumber(orderNumber) : null;
        if (order == null || !order.getUserId().equals(userId)) {
            return Plan.rejected("ORDER_NOT_FOUND");
        }
        if (order.statusEnum() != OrderStatus.COMPLETED) {
            return Plan.rejected("NOT_EXCHANGEABLE");
        }
        if (order.getExchangeOf() != null) {
            return Plan.rejected("EXCHANGED_TICKET");
        }
        TicketDetail oldItem = ticketItems.getTicketDetailById(order.getTicketItemId());
        TicketDetail newItem = ticketItems.getTicketDetailById(newTicketItemId);
        TripRouteInfo from = oldItem == null ? null : trips.getTripRouteInfo(oldItem.getTripId());
        TripRouteInfo to = newItem == null ? null : trips.getTripRouteInfo(newItem.getTripId());
        LocalDateTime now = LocalDateTime.now();
        if (from == null || !policy.isExchangeable(from.getDepartureTime(), now)) {
            return Plan.rejected("TOO_LATE_TO_EXCHANGE");
        }
        if (to == null || newTicketItemId.equals(order.getTicketItemId()) || to.isCancelled() || !to.getDepartureTime().isAfter(now)
                || !to.getOriginStationCode().equals(from.getOriginStationCode())
                || !to.getDestinationStationCode().equals(from.getDestinationStationCode())) {
            return Plan.rejected("EXCHANGE_TRIP_MISMATCH");
        }
        List<TicketOrderItem> all = orders.findItems(orderNumber);
        List<TicketOrderItem> chosen = new ArrayList<>();
        for (int position : tickets.stream().distinct().sorted().toList()) {
            if (position < 1 || position > all.size() || !all.get(position - 1).isActive()) {
                return Plan.rejected("TICKET_CHANGED");
            }
            chosen.add(all.get(position - 1));
        }
        if (tickets.isEmpty()) {
            chosen.addAll(all.stream().filter(TicketOrderItem::isActive).toList());
        }
        if (chosen.isEmpty()) {
            return Plan.rejected("NOT_EXCHANGEABLE");
        }
        for (TicketOrderItem item : chosen) {
            if (item.getUsedAt() != null) {
                return Plan.rejected("TICKET_USED");
            }
            if (item.getExchangedTo() != null) {
                return Plan.rejected("EXCHANGE_PENDING");
            }
        }
        return new Plan(null, order, newItem, chosen);
    }
}
