package com.vetautet.ddd.application.service.order.impl;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.order.SeatMapEntryDTO;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.application.service.order.OrderContextStore;
import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.application.service.payment.OnlinePaymentService;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.Seat;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import com.vetautet.ddd.domain.port.IdempotencyPort;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.SeatReserveResult;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.model.valueobject.StockReserveResult;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.repository.SeatRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Reserve in Redis before persisting, so requests after sell-out never reach the database. */
@Service
@Slf4j
public class OrderAppServiceImpl implements OrderAppService {

    private static final Duration CONTEXT_TTL_MARGIN = Duration.ofMinutes(10);

    private final StockReservationPort stockReservation;
    private final OrderContextStore contextStore;
    private final OnlinePaymentService onlinePaymentService;
    private final OrderPaymentTimeoutService orderPaymentTimeoutService;
    private final IdempotencyPort idempotencyStore;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final OrderDomainService orderDomainService;
    private final TicketDetailDomainService ticketDetailDomainService;
    private final PaymentDomainService paymentDomainService;
    private final ShippingDomainService shippingDomainService;
    private final SagaDomainService sagaDomainService;
    private final TrainTripDomainService trainTripDomainService;
    private final SeatRepository seatRepository;
    private final PromotionRepository promotionRepository;

    private final int maxQuantityPerOrder;
    private final int maxTicketsPerUser;

    public OrderAppServiceImpl(StockReservationPort stockReservation,
                               OrderContextStore contextStore,
                               OnlinePaymentService onlinePaymentService,
                               OrderPaymentTimeoutService orderPaymentTimeoutService,
                               IdempotencyPort idempotencyStore,
                               OrderTransactionalWriter orderTransactionalWriter,
                               OrderDomainService orderDomainService,
                               TicketDetailDomainService ticketDetailDomainService,
                               PaymentDomainService paymentDomainService,
                               ShippingDomainService shippingDomainService,
                               SagaDomainService sagaDomainService,
                               TrainTripDomainService trainTripDomainService,
                               SeatRepository seatRepository,
                               PromotionRepository promotionRepository,
                               @Value("${vetautet.order.max-quantity-per-order:5}") int maxQuantityPerOrder,
                               @Value("${vetautet.order.max-tickets-per-user:10}") int maxTicketsPerUser) {
        this.stockReservation = stockReservation;
        this.contextStore = contextStore;
        this.onlinePaymentService = onlinePaymentService;
        this.orderPaymentTimeoutService = orderPaymentTimeoutService;
        this.idempotencyStore = idempotencyStore;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.orderDomainService = orderDomainService;
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.paymentDomainService = paymentDomainService;
        this.shippingDomainService = shippingDomainService;
        this.sagaDomainService = sagaDomainService;
        this.trainTripDomainService = trainTripDomainService;
        this.seatRepository = seatRepository;
        this.promotionRepository = promotionRepository;
        this.maxQuantityPerOrder = maxQuantityPerOrder;
        this.maxTicketsPerUser = maxTicketsPerUser;
    }

    @Override
    public PlaceOrderResult placeOrder(PlaceOrderCommand command) {
        PlaceOrderResult validationError = validate(command);
        if (validationError != null) {
            log.info("Rejected place-order request: {}", validationError.getMessage());
            return validationError;
        }

        Long userId = command.getUserId();
        String idempotencyKey = command.getIdempotencyKey();

        PlaceOrderResult idempotencyResult = checkIdempotency(userId, idempotencyKey);
        if (idempotencyResult != null) {
            return idempotencyResult;
        }

        TicketDetail ticketItem = ticketDetailDomainService.getTicketDetailById(command.getTicketItemId());
        if (ticketItem == null) {
            log.warn("Unknown ticket item {} requested by user {}", command.getTicketItemId(), userId);
            idempotencyStore.release(userId, idempotencyKey);
            return PlaceOrderResult.rejected("INVALID_REQUEST", "Unknown ticket item");
        }

        boolean hasSeatInventory = ticketItem.getTripId() != null;

        if (hasSeatInventory && (command.getPassengers() == null
                || command.getPassengers().size() != command.getQuantity())) {
            idempotencyStore.release(userId, idempotencyKey);
            return PlaceOrderResult.rejected("INVALID_REQUEST",
                    "A passenger (name/id) is required per seat for trip bookings");
        }

        if (ticketItem.getPriceFlash() == null && ticketItem.getPriceOriginal() == null) {
            log.error("ticket_item {} has neither price_flash nor price_original - refusing to sell it", ticketItem.getId());
            idempotencyStore.release(userId, idempotencyKey);
            return PlaceOrderResult.rejected("INVALID_REQUEST", "Ticket item has no price");
        }

        // Every lookup that can fail runs BEFORE the reservation: once stock is held, the only
        // failure path that gives it back is the one inside createOrderAwaitingPayment.
        // A missing trip here is a data bug (every trip-linked ticket_item must point at a real
        // train_trip), not worth failing the sale over - fall back to what the client sent.
        TripRouteInfo tripRouteInfo = null;
        if (hasSeatInventory) {
            tripRouteInfo = trainTripDomainService.getTripRouteInfo(ticketItem.getTripId());
            if (tripRouteInfo == null) {
                log.error("ticket_item {} has trip_id {} but no matching train_trip - falling back to client-supplied passenger fields",
                        ticketItem.getId(), ticketItem.getTripId());
            }
        }

        BigDecimal unitPrice = unitPriceOf(ticketItem);

        List<String> assignedSeats = null;

        if (hasSeatInventory) {
            List<String> requestedSeats = requestedSeatNumbers(command);
            if (requestedSeats != null
                    && (requestedSeats.size() != command.getQuantity()
                        || requestedSeats.stream().anyMatch(s -> s == null || s.isBlank()))) {
                idempotencyStore.release(userId, idempotencyKey);
                return PlaceOrderResult.rejected("INVALID_REQUEST",
                        "Either every passenger picks a seat, or none do");
            }
            if (requestedSeats != null && new HashSet<>(requestedSeats).size() != requestedSeats.size()) {
                idempotencyStore.release(userId, idempotencyKey);
                return PlaceOrderResult.rejected("INVALID_REQUEST", "Duplicate seat requested");
            }

            SeatReserveResult seatReserveResult = requestedSeats != null
                    ? stockReservation.reserveSpecificSeats(
                            command.getTicketItemId(), userId, requestedSeats, maxTicketsPerUser)
                    : stockReservation.reserveSeats(
                            command.getTicketItemId(), userId, command.getQuantity(), maxTicketsPerUser);
            if (!seatReserveResult.isSuccess()) {
                idempotencyStore.release(userId, idempotencyKey);
                return toRejection(seatReserveResult.status());
            }
            assignedSeats = seatReserveResult.seatNumbers();
        } else {
            StockReserveResult reserveResult = stockReservation.reserve(
                    command.getTicketItemId(), userId, command.getQuantity(), maxTicketsPerUser);

            if (!reserveResult.isSuccess()) {
                idempotencyStore.release(userId, idempotencyKey);
                return toRejection(reserveResult);
            }
        }

        // Stock/seats are held from here on, so every failure path below must give them back.
        return createOrderAwaitingPayment(command, ticketItem, unitPrice, assignedSeats, tripRouteInfo);
    }

    /** The regular price, or the price of the promotion running right now when that is lower. */
    private BigDecimal unitPriceOf(TicketDetail ticketItem) {
        long regular = ticketItem.getPriceFlash() != null ? ticketItem.getPriceFlash() : ticketItem.getPriceOriginal();
        RunningSale sale = promotionRepository
                .findRunningSales(List.of(ticketItem.getId()), LocalDateTime.now())
                .get(ticketItem.getId());
        return BigDecimal.valueOf(sale == null ? regular : Math.min(regular, sale.getSalePrice()));
    }

    // null = no seat picked by the client (caller falls back to random SPOP assignment, same as
    // before this feature existed); non-null = every passenger named a seat, honor those exactly.
    private List<String> requestedSeatNumbers(PlaceOrderCommand command) {
        if (command.getPassengers() == null || command.getPassengers().isEmpty()) {
            return null;
        }
        boolean anySelected = command.getPassengers().stream()
                .anyMatch(p -> p.getSeatNumber() != null && !p.getSeatNumber().isBlank());
        if (!anySelected) {
            return null;
        }
        List<String> seats = new ArrayList<>(command.getPassengers().size());
        for (PlaceOrderCommand.PassengerCommand passenger : command.getPassengers()) {
            seats.add(passenger.getSeatNumber());
        }
        return seats;
    }

    @Override
    public List<SeatMapEntryDTO> getSeatMap(Long ticketItemId) {
        List<Seat> seats = seatRepository.findByTicketItemId(ticketItemId);
        Set<String> available = stockReservation.getAvailableSeatNumbers(ticketItemId);

        // findByTicketItemId orders by seat_number as a string ("A1" < "A10" < "A2" < ...), which
        // doesn't match the physical seat layout a seat map needs to render in - sort naturally
        // (letter prefix, then numeric suffix) instead.
        List<Seat> sorted = new ArrayList<>(seats);
        sorted.sort(Comparator.comparing((Seat s) -> alphaPrefix(s.getSeatNumber()))
                .thenComparingInt(s -> numericSuffix(s.getSeatNumber())));

        List<SeatMapEntryDTO> result = new ArrayList<>(sorted.size());
        Set<String> dedup = new LinkedHashSet<>();
        for (Seat seat : sorted) {
            if (!dedup.add(seat.getSeatNumber())) {
                continue;
            }
            result.add(new SeatMapEntryDTO()
                    .setSeatNumber(seat.getSeatNumber())
                    .setAvailable(available.contains(seat.getSeatNumber())));
        }
        return result;
    }

    private static String alphaPrefix(String seatNumber) {
        int i = 0;
        while (i < seatNumber.length() && !Character.isDigit(seatNumber.charAt(i))) {
            i++;
        }
        return seatNumber.substring(0, i);
    }

    private static int numericSuffix(String seatNumber) {
        int i = 0;
        while (i < seatNumber.length() && !Character.isDigit(seatNumber.charAt(i))) {
            i++;
        }
        String digits = seatNumber.substring(i);
        return digits.isEmpty() ? 0 : Integer.parseInt(digits);
    }

    private PlaceOrderResult checkIdempotency(Long userId, String idempotencyKey) {
        String previousOrderNumber = idempotencyStore.recallResult(userId, idempotencyKey);
        if (previousOrderNumber != null) {
            log.info("Replaying idempotency key {} for user {} - returning order {}",
                    idempotencyKey, userId, previousOrderNumber);
            return PlaceOrderResult.duplicate(previousOrderNumber);
        }

        boolean acquired = idempotencyStore.tryAcquire(userId, idempotencyKey);
        if (acquired) {
            return null;
        }

        TicketOrder inFlight = orderDomainService.findByIdempotencyKey(userId, idempotencyKey);
        if (inFlight != null) {
            return PlaceOrderResult.duplicate(inFlight.getOrderNumber());
        }
        return PlaceOrderResult.rejected("DUPLICATE_IN_PROGRESS",
                "An identical request is being processed, please retry shortly");
    }

    private PlaceOrderResult createOrderAwaitingPayment(PlaceOrderCommand command, TicketDetail ticketItem,
                                                         BigDecimal unitPrice, List<String> assignedSeats, TripRouteInfo tripRouteInfo) {
        Long userId = command.getUserId();
        String idempotencyKey = command.getIdempotencyKey();
        String orderNumber = OrderNumber.generate();

        BigDecimal totalAmount;
        TicketOrder order;
        try {
            // Building the rows is inside the try too: e.g. LocalDateTime.parse on a malformed
            // client-supplied departureTime must not strand the seats already held in Redis.
            totalAmount = unitPrice.multiply(BigDecimal.valueOf(command.getQuantity()));
            order = buildOrder(command, orderNumber, totalAmount);
            orderTransactionalWriter.persistOrder(order,
                    buildItems(command, orderNumber, unitPrice, ticketItem, assignedSeats, tripRouteInfo),
                    command.getPaymentMethod());
        } catch (RuntimeException e) {
            // No order row means nothing will ever expire it, so the Redis stock must be returned here.
            log.error("Failed to persist order {} - returning reserved stock", orderNumber, e);
            if (assignedSeats != null) {
                stockReservation.releaseSeats(command.getTicketItemId(), userId, assignedSeats, orderNumber);
            } else {
                stockReservation.release(
                        command.getTicketItemId(), userId, command.getQuantity(), orderNumber);
            }
            idempotencyStore.release(userId, idempotencyKey);
            throw e;
        }

        // The order is committed: failures below must not release stock; the safety-net job covers a missed ZADD.
        try {
            contextStore.save(orderNumber, buildContext(command, totalAmount),
                    orderPaymentTimeoutService.paymentTimeout().plus(CONTEXT_TTL_MARGIN));
            orderPaymentTimeoutService.schedule(order);
            idempotencyStore.rememberResult(userId, idempotencyKey, orderNumber);
        } catch (Exception e) {
            log.error("Order {} persisted but post-commit Redis writes failed", orderNumber, e);
        }

        LocalDateTime deadline = orderPaymentTimeoutService.paymentDeadlineOf(order);
        log.info("Accepted order {} - user {}, item {}, qty {}, amount {}, pay before {}",
                orderNumber, userId, command.getTicketItemId(), command.getQuantity(), totalAmount, deadline);
        return PlaceOrderResult.accepted(orderNumber)
                .setMessage("Order created, awaiting payment")
                .setPaymentDeadline(deadline);
    }

    @Override
    public PlaceOrderResult payOrder(String orderNumber, PayOrderCommand command) {
        if (!OrderNumber.isValid(orderNumber)) {
            return PlaceOrderResult.rejected("ORDER_NOT_FOUND", "Order not found");
        }
        TicketOrder order = orderDomainService.findByOrderNumber(orderNumber);
        if (order == null || command.getUserId() == null || !command.getUserId().equals(order.getUserId())) {
            return PlaceOrderResult.rejected("ORDER_NOT_FOUND", "Order not found");
        }

        PlaceOrderResult notPayable = rejectIfNotPayable(order);
        if (notPayable != null) {
            return notPayable;
        }

        LocalDateTime deadline = orderPaymentTimeoutService.paymentDeadlineOf(order);
        if (LocalDateTime.now().isAfter(deadline)) {
            orderPaymentTimeoutService.scheduleNow(orderNumber);
            return PlaceOrderResult.rejected("PAYMENT_EXPIRED", "The payment window for this order has closed");
        }

        OrderContext context = contextStore.load(order);
        if (command.getPaymentMethod() != null && !command.getPaymentMethod().isBlank()) {
            context.setPaymentMethod(command.getPaymentMethod());
        }

        if (onlinePaymentService.handles(context.getPaymentMethod())) {
            return sendToPaymentPage(order, context.getPaymentMethod(), deadline, command);
        }

        if (!orderTransactionalWriter.startPaymentSaga(orderNumber, context)) {
            PlaceOrderResult lostRace = rejectIfNotPayable(orderDomainService.findByOrderNumber(orderNumber));
            return lostRace != null ? lostRace
                    : PlaceOrderResult.rejected("PAYMENT_CONFLICT", "Order state changed, please retry");
        }

        contextStore.discardAfterPayment(orderNumber);
        return PlaceOrderResult.accepted(orderNumber).setMessage("Payment processing");
    }

    /** The order stays CREATED: OnlinePaymentService starts the saga once the provider confirms the money. */
    private PlaceOrderResult sendToPaymentPage(TicketOrder order, String method, LocalDateTime deadline, PayOrderCommand command) {
        if (command.getCallbackBaseUrl() == null || command.getCallbackBaseUrl().isBlank()) {
            return PlaceOrderResult.rejected("INVALID_REQUEST", method + " needs a callback address: pay through the gateway");
        }
        try {
            String url = onlinePaymentService.start(order, method, deadline,
                    new OnlinePaymentProvider.CheckoutInfo(command.getClientIp(), command.getLocale(), command.getCallbackBaseUrl()),
                    command.getReturnUrl());
            return PlaceOrderResult.accepted(order.getOrderNumber())
                    .setMessage("Continue on the payment page")
                    .setPaymentDeadline(deadline)
                    .setPaymentUrl(url);
        } catch (OnlinePaymentProvider.ProviderException e) {
            log.error("Could not open the {} payment page for order {}", method, order.getOrderNumber(), e);
            return PlaceOrderResult.rejected("PAYMENT_GATEWAY_ERROR", "The payment page is unavailable, please retry or choose another method");
        }
    }

    private PlaceOrderResult rejectIfNotPayable(TicketOrder order) {
        return switch (order.statusEnum()) {
            case CREATED -> null;
            case EXPIRED -> PlaceOrderResult.rejected("PAYMENT_EXPIRED", "The payment window for this order has closed");
            case CANCELLED, FAILED -> PlaceOrderResult.rejected("ORDER_CLOSED", "This order is no longer active");
            default -> PlaceOrderResult.accepted(order.getOrderNumber())
                    .setMessage("Payment already submitted for this order");
        };
    }

    private PlaceOrderResult validate(PlaceOrderCommand command) {
        if (command.getUserId() == null || command.getTicketItemId() == null) {
            return PlaceOrderResult.rejected("INVALID_REQUEST", "userId and ticketItemId are required");
        }
        if (command.getQuantity() <= 0 || command.getQuantity() > maxQuantityPerOrder) {
            return PlaceOrderResult.rejected("INVALID_REQUEST",
                    "Quantity must be between 1 and " + maxQuantityPerOrder);
        }
        if (command.getIdempotencyKey() == null || command.getIdempotencyKey().isBlank()) {
            return PlaceOrderResult.rejected("INVALID_REQUEST", "idempotencyKey is required");
        }
        if (command.getPassengers() != null && !command.getPassengers().isEmpty()
                && command.getPassengers().size() != command.getQuantity()) {
            return PlaceOrderResult.rejected("INVALID_REQUEST",
                    "Passenger count must match the quantity");
        }
        return null;
    }

    private PlaceOrderResult toRejection(StockReserveResult reserveResult) {
        return switch (reserveResult) {
            case SOLD_OUT -> PlaceOrderResult.rejected("SOLD_OUT", "This ticket class is sold out");
            case USER_LIMIT_EXCEEDED -> PlaceOrderResult.rejected("USER_LIMIT_EXCEEDED",
                    "You have reached the maximum number of tickets for this class");
            case STOCK_NOT_WARMED -> {
                log.error("Stock key missing in Redis - the warm-up job has not run for this item");
                yield PlaceOrderResult.rejected("STOCK_NOT_WARMED",
                        "Ticket sales are not open yet, please try again shortly");
            }
            case RESERVED -> null;
        };
    }

    private TicketOrder buildOrder(PlaceOrderCommand command, String orderNumber, BigDecimal totalAmount) {
        return new TicketOrder()
                .setOrderNumber(orderNumber)
                .setUserId(command.getUserId())
                .setTicketItemId(command.getTicketItemId())
                .setQuantity(command.getQuantity())
                .setTotalAmount(totalAmount)
                .setTerminalId(command.getTerminalId() == null ? "WEB" : command.getTerminalId())
                .setOrderDate(LocalDateTime.now())
                .setOrderNotes(command.getOrderNotes())
                .setIdempotencyKey(command.getIdempotencyKey())
                .withStatus(OrderStatus.CREATED);
    }

    private List<TicketOrderItem> buildItems(PlaceOrderCommand command, String orderNumber, BigDecimal unitPrice,
                                             TicketDetail ticketItem, List<String> assignedSeats,
                                             TripRouteInfo tripRouteInfo) {
        List<TicketOrderItem> items = new ArrayList<>();
        if (command.getPassengers() == null) {
            return items;
        }
        int index = 0;
        for (PlaceOrderCommand.PassengerCommand passenger : command.getPassengers()) {
            TicketOrderItem item = new TicketOrderItem()
                    .setOrderNumber(orderNumber)
                    .setTicketItemId(command.getTicketItemId())
                    .setPassengerName(passenger.getPassengerName())
                    .setPassengerId(passenger.getPassengerId())
                    .setDepartureStation(passenger.getDepartureStation())
                    .setArrivalStation(passenger.getArrivalStation())
                    .setDepartureTime(passenger.getDepartureTime() == null
                            ? null : LocalDateTime.parse(passenger.getDepartureTime()))
                    .setSeatClass(passenger.getSeatClass())
                    .setSeatNumber(passenger.getSeatNumber())
                    .setTicketPrice(unitPrice);

            // Trip-linked booking: overwrite whatever the client sent with the real catalog data
            // and the seat this order actually, atomically, reserved.
            if (assignedSeats != null) {
                item.setSeatNumber(assignedSeats.get(index));
                if (ticketItem.getSeatClass() != null) {
                    item.setSeatClass(ticketItem.getSeatClass());
                }
                if (tripRouteInfo != null) {
                    item.setDepartureStation(tripRouteInfo.getOriginStationCode())
                            .setArrivalStation(tripRouteInfo.getDestinationStationCode())
                            .setDepartureTime(tripRouteInfo.getDepartureTime());
                }
            }

            items.add(item);
            index++;
        }
        return items;
    }

    private OrderContext buildContext(PlaceOrderCommand command, BigDecimal totalAmount) {
        return new OrderContext()
                .setUserId(command.getUserId())
                .setTicketItemId(command.getTicketItemId())
                .setQuantity(command.getQuantity())
                .setTotalAmount(totalAmount)
                .setPaymentMethod(command.getPaymentMethod() == null ? OrderContextStore.DEFAULT_PAYMENT_METHOD : command.getPaymentMethod())
                .setDeliveryMethod(command.getDeliveryMethod() == null ? OrderContextStore.DEFAULT_DELIVERY_METHOD : command.getDeliveryMethod())
                .setRecipientName(command.getRecipientName())
                .setRecipientContact(command.getRecipientContact());
    }

    @Override
    public OrderDetailDTO getOrder(String orderNumber) {
        // A malformed number (any user-typed URL) cannot name a partition: it is simply not found.
        if (!OrderNumber.isValid(orderNumber)) {
            return null;
        }
        TicketOrder order = orderDomainService.findByOrderNumber(orderNumber);
        if (order == null) {
            log.info("Order {} not found", orderNumber);
            return null;
        }
        return assemble(order, true);
    }

    @Override
    public List<OrderDetailDTO> getOrdersOfUser(Long userId, int months, int limit) {
        List<TicketOrder> orders = orderDomainService.findRecentOrdersOfUser(userId, months, limit);
        List<OrderDetailDTO> result = new ArrayList<>(orders.size());
        for (TicketOrder order : orders) {
            result.add(assemble(order, false));
        }
        return result;
    }

    private OrderDetailDTO assemble(TicketOrder order, boolean withDetails) {
        OrderDetailDTO dto = new OrderDetailDTO()
                .setOrderNumber(order.getOrderNumber())
                .setUserId(order.getUserId())
                .setTicketItemId(order.getTicketItemId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount())
                .setTerminalId(order.getTerminalId())
                .setOrderDate(order.getOrderDate())
                .setOrderNotes(order.getOrderNotes())
                .setPaymentDeadline(orderPaymentTimeoutService.paymentDeadlineOf(order))
                .setStatus(order.statusEnum().name());

        if (!withDetails) {
            return dto;
        }

        SagaInstance saga = sagaDomainService.findByOrderNumber(order.getOrderNumber());
        if (saga != null) {
            dto.setSagaStep(saga.currentStepEnum().name());
            dto.setSagaStatus(saga.statusEnum().name());
        }

        PaymentTransaction payment = paymentDomainService.findByOrderNumber(order.getOrderNumber());
        if (payment != null) {
            dto.setPaymentStatus(payment.statusEnum().name());
            dto.setPaymentMethod(payment.getPaymentMethod());
        }

        ShippingOrder shipping = shippingDomainService.findByOrderNumber(order.getOrderNumber());
        if (shipping != null) {
            dto.setShippingStatus(shipping.statusEnum().name());
            dto.setTrackingCode(shipping.getTrackingCode());
        }

        List<TicketOrderItem> items = orderDomainService.findItems(order.getOrderNumber());
        List<OrderDetailDTO.PassengerDTO> passengers = new ArrayList<>(items.size());
        for (TicketOrderItem item : items) {
            passengers.add(new OrderDetailDTO.PassengerDTO()
                    .setPassengerName(item.getPassengerName())
                    .setPassengerId(item.getPassengerId())
                    .setDepartureStation(item.getDepartureStation())
                    .setArrivalStation(item.getArrivalStation())
                    .setDepartureTime(item.getDepartureTime())
                    .setSeatClass(item.getSeatClass())
                    .setSeatNumber(item.getSeatNumber())
                    .setTicketPrice(item.getTicketPrice()));
        }
        dto.setPassengers(passengers);
        return dto;
    }
}
