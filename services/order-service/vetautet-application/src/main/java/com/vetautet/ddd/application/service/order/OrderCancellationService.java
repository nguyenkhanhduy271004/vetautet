package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.application.messaging.OrderEvent;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.model.order.CancellationResult;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.domain.service.RefundPolicy;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

/**
 * A customer returning tickets of a paid order. Returning all of them closes the order right away and the saga runs
 * backwards to revoke the ticket, return the seats and send the money back. Returning some leaves the order open:
 * TicketChangeWriter closes those tickets and TicketChangeJob sends the money.
 */
@Service
@Slf4j
public class OrderCancellationService {

    private final OrderDomainService orderDomainService;
    private final PaymentDomainService paymentDomainService;
    private final TicketDetailDomainService ticketDetailDomainService;
    private final TrainTripDomainService trainTripDomainService;
    private final PromotionRepository promotionRepository;
    private final RefundPolicy refundPolicy;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final TicketChangeWriter ticketChanges;

    public OrderCancellationService(OrderDomainService orderDomainService,
                                    PaymentDomainService paymentDomainService,
                                    TicketDetailDomainService ticketDetailDomainService,
                                    TrainTripDomainService trainTripDomainService,
                                    PromotionRepository promotionRepository,
                                    RefundPolicy refundPolicy,
                                    OrderTransactionalWriter orderTransactionalWriter,
                                    TicketChangeWriter ticketChanges) {
        this.orderDomainService = orderDomainService;
        this.paymentDomainService = paymentDomainService;
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.trainTripDomainService = trainTripDomainService;
        this.promotionRepository = promotionRepository;
        this.refundPolicy = refundPolicy;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.ticketChanges = ticketChanges;
    }

    /** What the customer would get back right now for the whole order. Changes nothing. */
    public CancellationResult quote(String orderNumber, Long userId) {
        return quote(orderNumber, userId, List.of());
    }

    /** @param tickets positions of the tickets within the order, from 1; empty = all that are left */
    public CancellationResult quote(String orderNumber, Long userId, List<Integer> tickets) {
        TicketOrder order = findOwn(orderNumber, userId);
        return order == null ? CancellationResult.rejected("ORDER_NOT_FOUND") : plan(order, tickets).result();
    }

    public CancellationResult cancel(String orderNumber, Long userId, BigDecimal expectedRefund) {
        return cancel(orderNumber, userId, expectedRefund, List.of());
    }

    /** @param expectedRefund what the customer was shown; a lower refund is not accepted on their behalf */
    public CancellationResult cancel(String orderNumber, Long userId, BigDecimal expectedRefund, List<Integer> tickets) {
        TicketOrder order = findOwn(orderNumber, userId);
        if (order == null) {
            return CancellationResult.rejected("ORDER_NOT_FOUND");
        }
        Plan plan = plan(order, tickets);
        CancellationResult quote = plan.result();
        if (!quote.accepted() || order.statusEnum() == OrderStatus.CANCELLED) {
            return quote;
        }
        if (quote.refundAmount().compareTo(expectedRefund) < 0) {
            return CancellationResult.rejected("REFUND_CHANGED");
        }
        try {
            if (!plan.wholeOrder()) {
                ticketChanges.returnTickets(order, plan.items(), plan.refunds(), plan.promotionTickets());
            } else if (!orderTransactionalWriter.startReturn(
                    orderNumber, quote.refundAmount(), contextOf(order), OrderEvent.CUSTOMER_RETURN)) {
                // Lost against a second click: the order is closed now, which counts as done.
                return alreadyReturned(orderDomainService.findByOrderNumber(orderNumber));
            }
        } catch (TicketChangeWriter.TicketChangedException e) {
            log.info(e.getMessage());
            return CancellationResult.rejected("TICKET_CHANGED");
        }
        log.info("Order {} returned by the customer (whole order: {}) - fee {}%, refund {}",
                orderNumber, plan.wholeOrder(), quote.feePercent(), quote.refundAmount());
        return quote;
    }

    OrderContext contextOf(TicketOrder order) {
        return new OrderContext()
                .setUserId(order.getUserId())
                .setTicketItemId(order.getTicketItemId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount())
                .setPaymentMethod(paymentDomainService.findByOrderNumber(order.getOrderNumber()).getPaymentMethod());
    }

    /** @param refunds what goes back per ticket, by item id */
    private record Plan(CancellationResult result, boolean wholeOrder, List<TicketOrderItem> items,
                        Map<Long, BigDecimal> refunds, int promotionTickets) {

        static Plan of(CancellationResult result) {
            return new Plan(result, true, List.of(), Map.of(), 0);
        }

        static Plan rejected(String failureCode) {
            return of(CancellationResult.rejected(failureCode));
        }
    }

    private Plan plan(TicketOrder order, List<Integer> tickets) {
        if (order.statusEnum() == OrderStatus.CANCELLED) {
            return Plan.of(alreadyReturned(order));
        }
        if (order.statusEnum() != OrderStatus.COMPLETED) {
            return Plan.rejected("NOT_RETURNABLE");
        }
        if (order.getExchangeOf() != null) {
            return Plan.rejected("EXCHANGED_TICKET");
        }
        TicketDetail ticketItem = ticketDetailDomainService.getTicketDetailById(order.getTicketItemId());
        TripRouteInfo trip = ticketItem == null || ticketItem.getTripId() == null
                ? null : trainTripDomainService.getTripRouteInfo(ticketItem.getTripId());
        if (trip == null) {
            // Without a trip the only departure time is the one the client typed in.
            return Plan.rejected("NOT_RETURNABLE");
        }
        LocalDateTime now = LocalDateTime.now();
        if (refundPolicy.isTooLate(trip.getDepartureTime(), now)) {
            return Plan.rejected("TOO_LATE_TO_RETURN");
        }
        int fee = refundPolicy.feePercent(trip.getDepartureTime(), now, false);
        int promotionFee = refundPolicy.feePercent(trip.getDepartureTime(), now, true);
        BigDecimal salePrice = salePriceAt(order);

        List<TicketOrderItem> all = orderDomainService.findItems(order.getOrderNumber());
        if (all.isEmpty()) {
            boolean promotion = salePrice != null
                    && order.getTotalAmount().compareTo(salePrice.multiply(BigDecimal.valueOf(order.getQuantity()))) == 0;
            int percent = promotion ? promotionFee : fee;
            return Plan.of(CancellationResult.accepted(percent, order.getTotalAmount(),
                    refundPolicy.refundAmount(order.getTotalAmount(), percent)));
        }

        List<TicketOrderItem> active = all.stream().filter(TicketOrderItem::isActive).toList();
        List<TicketOrderItem> chosen = new ArrayList<>();
        for (int position : tickets.stream().distinct().sorted().toList()) {
            if (position < 1 || position > all.size() || !all.get(position - 1).isActive()) {
                return Plan.rejected("TICKET_CHANGED");
            }
            chosen.add(all.get(position - 1));
        }
        if (chosen.isEmpty()) {
            chosen.addAll(active);
        }
        BigDecimal paid = BigDecimal.ZERO;
        BigDecimal refund = BigDecimal.ZERO;
        int promotionTickets = 0;
        Map<Long, BigDecimal> refunds = new LinkedHashMap<>();
        for (TicketOrderItem item : chosen) {
            if (item.getUsedAt() != null) {
                return Plan.rejected("TICKET_USED");
            }
            if (item.getExchangedTo() != null) {
                return Plan.rejected("EXCHANGE_PENDING");
            }
            boolean promotion = salePrice != null && salePrice.compareTo(item.getTicketPrice()) == 0;
            BigDecimal back = refundPolicy.refundAmount(item.getTicketPrice(), promotion ? promotionFee : fee);
            refunds.put(item.getId(), back);
            paid = paid.add(item.getTicketPrice());
            refund = refund.add(back);
            promotionTickets += promotion ? 1 : 0;
        }
        return new Plan(CancellationResult.accepted(percentOf(paid.subtract(refund), paid), paid, refund),
                chosen.size() == active.size(), chosen, refunds, promotionTickets);
    }

    private static int percentOf(BigDecimal part, BigDecimal whole) {
        return whole.signum() == 0 ? 0
                : part.multiply(BigDecimal.valueOf(100)).divide(whole, 0, RoundingMode.HALF_UP).intValue();
    }

    /** Repeating a return that went through gives the same answer. Orders the system cancelled have no agreed refund. */
    private CancellationResult alreadyReturned(TicketOrder order) {
        PaymentTransaction payment = paymentDomainService.findByOrderNumber(order.getOrderNumber());
        BigDecimal refund = payment == null ? null : payment.getRefundAmount();
        if (order.statusEnum() != OrderStatus.CANCELLED || refund == null
                || refund.signum() == 0
                || refund.compareTo(order.getTotalAmount()) >= 0) {
            return CancellationResult.rejected("NOT_RETURNABLE");
        }
        int feePercent = percentOf(order.getTotalAmount().subtract(refund), order.getTotalAmount());
        return CancellationResult.accepted(feePercent, order.getTotalAmount(), refund);
    }

    /** Looks at the sale that ran when the order was placed: today's price says nothing about it. */
    private BigDecimal salePriceAt(TicketOrder order) {
        RunningSale sale = promotionRepository
                .findRunningSales(List.of(order.getTicketItemId()), order.getOrderDate())
                .get(order.getTicketItemId());
        return sale == null ? null : BigDecimal.valueOf(sale.getSalePrice());
    }

    private TicketOrder findOwn(String orderNumber, Long userId) {
        if (!OrderNumber.isValid(orderNumber)) {
            return null;
        }
        TicketOrder order = orderDomainService.findByOrderNumber(orderNumber);
        return order == null || !order.getUserId().equals(userId) ? null : order;
    }
}
