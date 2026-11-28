package com.vetautet.ddd.application.service.order.impl;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.order.SeatMapEntryDTO;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.application.service.order.OrderPaymentTimeoutService;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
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
import com.vetautet.ddd.infrastructure.cache.redis.IdempotencyRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.PendingPaymentRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.SeatReserveResult;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.StockReserveResult;
import com.vetautet.ddd.infrastructure.persistence.mapper.SeatSqlMapper;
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

    private static final String DEFAULT_PAYMENT_METHOD = "VNPAY";
    private static final String DEFAULT_DELIVERY_METHOD = "E_TICKET";
    private static final Duration CONTEXT_TTL_MARGIN = Duration.ofMinutes(10);

    private final ObjectMapper objectMapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    private final StockRedisRepository stockRedisRepository;
    private final PendingPaymentRedisRepository pendingPaymentRedisRepository;
    private final OrderPaymentTimeoutService orderPaymentTimeoutService;
    private final IdempotencyRedisRepository idempotencyRedisRepository;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final OrderDomainService orderDomainService;
    private final TicketDetailDomainService ticketDetailDomainService;
    private final PaymentDomainService paymentDomainService;
    private final ShippingDomainService shippingDomainService;
    private final SagaDomainService sagaDomainService;
    private final TrainTripDomainService trainTripDomainService;
    private final SeatSqlMapper seatSqlMapper;

    private final int maxQuantityPerOrder;
    private final int maxTicketsPerUser;

    public OrderAppServiceImpl(StockRedisRepository stockRedisRepository,
                               PendingPaymentRedisRepository pendingPaymentRedisRepository,
                               OrderPaymentTimeoutService orderPaymentTimeoutService,
                               IdempotencyRedisRepository idempotencyRedisRepository,
                               OrderTransactionalWriter orderTransactionalWriter,
                               OrderDomainService orderDomainService,
                               TicketDetailDomainService ticketDetailDomainService,
                               PaymentDomainService paymentDomainService,
                               ShippingDomainService shippingDomainService,
                               SagaDomainService sagaDomainService,
                               TrainTripDomainService trainTripDomainService,
                               SeatSqlMapper seatSqlMapper,
                               @Value("${vetautet.order.max-quantity-per-order:5}") int maxQuantityPerOrder,
                               @Value("${vetautet.order.max-tickets-per-user:10}") int maxTicketsPerUser) {
        this.stockRedisRepository = stockRedisRepository;
        this.pendingPaymentRedisRepository = pendingPaymentRedisRepository;
        this.orderPaymentTimeoutService = orderPaymentTimeoutService;
        this.idempotencyRedisRepository = idempotencyRedisRepository;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.orderDomainService = orderDomainService;
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.paymentDomainService = paymentDomainService;
        this.shippingDomainService = shippingDomainService;
        this.sagaDomainService = sagaDomainService;
        this.trainTripDomainService = trainTripDomainService;
        this.seatSqlMapper = seatSqlMapper;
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
            idempotencyRedisRepository.release(userId, idempotencyKey);
            return PlaceOrderResult.rejected("INVALID_REQUEST", "Unknown ticket item");
        }

        boolean hasSeatInventory = ticketItem.getTripId() != null;

        if (hasSeatInventory && (command.getPassengers() == null
                || command.getPassengers().size() != command.getQuantity())) {
            idempotencyRedisRepository.release(userId, idempotencyKey);
            return PlaceOrderResult.rejected("INVALID_REQUEST",
                    "A passenger (name/id) is required per seat for trip bookings");
        }

        List<String> assignedSeats = null;
        TripRouteInfo tripRouteInfo = null;

        if (hasSeatInventory) {
            List<String> requestedSeats = requestedSeatNumbers(command);
            if (requestedSeats != null
                    && (requestedSeats.size() != command.getQuantity()
                        || requestedSeats.stream().anyMatch(s -> s == null || s.isBlank()))) {
                idempotencyRedisRepository.release(userId, idempotencyKey);
                return PlaceOrderResult.rejected("INVALID_REQUEST",
                        "Either every passenger picks a seat, or none do");
            }
            if (requestedSeats != null && new HashSet<>(requestedSeats).size() != requestedSeats.size()) {
                idempotencyRedisRepository.release(userId, idempotencyKey);
                return PlaceOrderResult.rejected("INVALID_REQUEST", "Duplicate seat requested");
            }

            SeatReserveResult seatReserveResult = requestedSeats != null
                    ? stockRedisRepository.reserveSpecificSeats(
                            command.getTicketItemId(), userId, requestedSeats, maxTicketsPerUser)
                    : stockRedisRepository.reserveSeats(
                            command.getTicketItemId(), userId, command.getQuantity(), maxTicketsPerUser);
            if (!seatReserveResult.isSuccess()) {
                idempotencyRedisRepository.release(userId, idempotencyKey);
                return toRejection(seatReserveResult.status());
            }
            assignedSeats = seatReserveResult.seatNumbers();

            // Looked up after the reservation succeeds: a missing trip here would be a data bug
            // (every trip-linked ticket_item must point at a real train_trip), not a sale-time
            // condition worth failing the reservation over - fall back to whatever the client sent.
            tripRouteInfo = trainTripDomainService.getTripRouteInfo(ticketItem.getTripId());
            if (tripRouteInfo == null) {
                log.error("ticket_item {} has trip_id {} but no matching train_trip - falling back to client-supplied passenger fields",
                        ticketItem.getId(), ticketItem.getTripId());
            }
        } else {
            StockReserveResult reserveResult = stockRedisRepository.reserve(
                    command.getTicketItemId(), userId, command.getQuantity(), maxTicketsPerUser);

            if (!reserveResult.isSuccess()) {
                idempotencyRedisRepository.release(userId, idempotencyKey);
                return toRejection(reserveResult);
            }
        }

        // Stock/seats are held from here on, so every failure path below must give them back.
        return createOrderAwaitingPayment(command, ticketItem, assignedSeats, tripRouteInfo);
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
        List<Seat> seats = seatSqlMapper.findByTicketItemId(ticketItemId);
        Set<String> available = stockRedisRepository.getAvailableSeatNumbers(ticketItemId);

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
        String previousOrderNumber = idempotencyRedisRepository.recallResult(userId, idempotencyKey);
        if (previousOrderNumber != null) {
            log.info("Replaying idempotency key {} for user {} - returning order {}",
                    idempotencyKey, userId, previousOrderNumber);
            return PlaceOrderResult.duplicate(previousOrderNumber);
        }

        boolean acquired = idempotencyRedisRepository.tryAcquire(userId, idempotencyKey);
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
                                                         List<String> assignedSeats, TripRouteInfo tripRouteInfo) {
        Long userId = command.getUserId();
        String idempotencyKey = command.getIdempotencyKey();
        String orderNumber = OrderNumber.generate();

        BigDecimal unitPrice = BigDecimal.valueOf(
                ticketItem.getPriceFlash() != null ? ticketItem.getPriceFlash() : ticketItem.getPriceOriginal());
        BigDecimal totalAmount = unitPrice.multiply(BigDecimal.valueOf(command.getQuantity()));
        TicketOrder order = buildOrder(command, orderNumber, totalAmount);

        try {
            orderTransactionalWriter.persistOrder(order,
                    buildItems(command, orderNumber, unitPrice, ticketItem, assignedSeats, tripRouteInfo));
        } catch (Exception e) {
            // No order row means nothing will ever expire it, so the Redis stock must be returned here.
            log.error("Failed to persist order {} - returning reserved stock", orderNumber, e);
            if (assignedSeats != null) {
                stockRedisRepository.releaseSeats(command.getTicketItemId(), userId, assignedSeats, orderNumber);
            } else {
                stockRedisRepository.release(
                        command.getTicketItemId(), userId, command.getQuantity(), orderNumber);
            }
            idempotencyRedisRepository.release(userId, idempotencyKey);
            throw e;
        }

        // The order is committed: failures below must not release stock; the safety-net job covers a missed ZADD.
        try {
            pendingPaymentRedisRepository.saveContext(orderNumber,
                    encodeContext(buildContext(command, totalAmount)),
                    orderPaymentTimeoutService.paymentTimeout().plus(CONTEXT_TTL_MARGIN));
            orderPaymentTimeoutService.schedule(order);
            idempotencyRedisRepository.rememberResult(userId, idempotencyKey, orderNumber);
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

        OrderContext context = loadContext(order);
        if (command.getPaymentMethod() != null) {
            context.setPaymentMethod(command.getPaymentMethod());
        }

        if (!orderTransactionalWriter.startPaymentSaga(orderNumber, context)) {
            PlaceOrderResult lostRace = rejectIfNotPayable(orderDomainService.findByOrderNumber(orderNumber));
            return lostRace != null ? lostRace
                    : PlaceOrderResult.rejected("PAYMENT_CONFLICT", "Order state changed, please retry");
        }

        try {
            pendingPaymentRedisRepository.remove(orderNumber);
            pendingPaymentRedisRepository.deleteContext(orderNumber);
        } catch (Exception e) {
            log.warn("Order {} paid but its expiry entry could not be cleared - the timeout will no-op", orderNumber, e);
        }
        return PlaceOrderResult.accepted(orderNumber).setMessage("Payment processing");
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

    private OrderContext loadContext(TicketOrder order) {
        String json = pendingPaymentRedisRepository.loadContext(order.getOrderNumber());
        if (json != null) {
            try {
                return objectMapper.readValue(json, OrderContext.class);
            } catch (Exception e) {
                log.warn("Unreadable payment context for order {} - rebuilding from the order row", order.getOrderNumber(), e);
            }
        } else {
            log.warn("Payment context missing for order {} - rebuilding from the order row", order.getOrderNumber());
        }
        return new OrderContext()
                .setUserId(order.getUserId())
                .setTicketItemId(order.getTicketItemId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount())
                .setPaymentMethod(DEFAULT_PAYMENT_METHOD)
                .setDeliveryMethod(DEFAULT_DELIVERY_METHOD);
    }

    private String encodeContext(OrderContext context) {
        try {
            return objectMapper.writeValueAsString(context);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to encode order context", e);
        }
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
                .setPaymentMethod(command.getPaymentMethod() == null ? DEFAULT_PAYMENT_METHOD : command.getPaymentMethod())
                .setDeliveryMethod(command.getDeliveryMethod() == null ? DEFAULT_DELIVERY_METHOD : command.getDeliveryMethod())
                .setRecipientName(command.getRecipientName())
                .setRecipientContact(command.getRecipientContact());
    }

    @Override
    public OrderDetailDTO getOrder(String orderNumber) {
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
