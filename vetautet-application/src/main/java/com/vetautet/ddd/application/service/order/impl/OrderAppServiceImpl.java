package com.vetautet.ddd.application.service.order.impl;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.valueobject.OrderNumber;
import com.vetautet.ddd.domain.service.OrderDomainService;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.IdempotencyRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.cache.redis.StockReserveResult;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * The booking hot path: idempotency latch, atomic Redis reservation, then one local transaction
 * writing the order and the saga, followed by the first saga event.
 *
 * <p>Reserving before persisting is the important ordering. The reverse would write a row for
 * every hopeful buyer and only then discover the train is full - millions of doomed rows and a
 * compensation storm. This way requests arriving after sell-out are refused by a single Redis
 * call and never reach the database.
 */
@Service
@Slf4j
public class OrderAppServiceImpl implements OrderAppService {

    private final StockRedisRepository stockRedisRepository;
    private final IdempotencyRedisRepository idempotencyRedisRepository;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final OrderDomainService orderDomainService;
    private final TicketDetailDomainService ticketDetailDomainService;
    private final PaymentDomainService paymentDomainService;
    private final ShippingDomainService shippingDomainService;
    private final SagaDomainService sagaDomainService;

    private final int maxQuantityPerOrder;
    private final int maxTicketsPerUser;

    public OrderAppServiceImpl(StockRedisRepository stockRedisRepository,
                               IdempotencyRedisRepository idempotencyRedisRepository,
                               OrderTransactionalWriter orderTransactionalWriter,
                               OrderDomainService orderDomainService,
                               TicketDetailDomainService ticketDetailDomainService,
                               PaymentDomainService paymentDomainService,
                               ShippingDomainService shippingDomainService,
                               SagaDomainService sagaDomainService,
                               @Value("${vetautet.order.max-quantity-per-order:5}") int maxQuantityPerOrder,
                               @Value("${vetautet.order.max-tickets-per-user:10}") int maxTicketsPerUser) {
        this.stockRedisRepository = stockRedisRepository;
        this.idempotencyRedisRepository = idempotencyRedisRepository;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.orderDomainService = orderDomainService;
        this.ticketDetailDomainService = ticketDetailDomainService;
        this.paymentDomainService = paymentDomainService;
        this.shippingDomainService = shippingDomainService;
        this.sagaDomainService = sagaDomainService;
        this.maxQuantityPerOrder = maxQuantityPerOrder;
        this.maxTicketsPerUser = maxTicketsPerUser;
    }

    /**
     * Four steps, in order - each one can stop the whole request:
     * 1) validate the request shape
     * 2) make sure this is not a retry of a request we already handled
     * 3) make sure a sellable ticket class was actually requested
     * 4) reserve stock, then create the order and kick off the saga
     */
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

        StockReserveResult reserveResult = stockRedisRepository.reserve(
                command.getTicketItemId(), userId, command.getQuantity(), maxTicketsPerUser);

        if (!reserveResult.isSuccess()) {
            idempotencyRedisRepository.release(userId, idempotencyKey);
            return toRejection(reserveResult);
        }

        // Stock is held from here on, so every failure path below must give it back.
        return createOrderAndStartSaga(command, ticketItem);
    }

    /**
     * Two layers against the same retry, checked in order:
     * - {@code recallResult}: this exact request already finished - hand back its order number.
     * - {@code tryAcquire}: nobody has finished it yet, but is another copy of this same request
     *   already being processed right now? If so, this call must not also create an order.
     *
     * @return a result to return immediately, or {@code null} if the caller should keep going
     */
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

        // Losing this race means an identical request is mid-flight right now, started by another
        // thread (or another pod) a moment before this one.
        TicketOrder inFlight = orderDomainService.findByIdempotencyKey(userId, idempotencyKey);
        if (inFlight != null) {
            return PlaceOrderResult.duplicate(inFlight.getOrderNumber());
        }
        return PlaceOrderResult.rejected("DUPLICATE_IN_PROGRESS",
                "An identical request is being processed, please retry shortly");
    }

    /**
     * Called only once stock is already reserved in Redis, so every exit path here - success or
     * failure - must either use that stock (by persisting the order) or give it back.
     */
    private PlaceOrderResult createOrderAndStartSaga(PlaceOrderCommand command, TicketDetail ticketItem) {
        Long userId = command.getUserId();
        String idempotencyKey = command.getIdempotencyKey();
        String orderNumber = OrderNumber.generate();

        try {
            BigDecimal unitPrice = BigDecimal.valueOf(
                    ticketItem.getPriceFlash() != null ? ticketItem.getPriceFlash() : ticketItem.getPriceOriginal());
            BigDecimal totalAmount = unitPrice.multiply(BigDecimal.valueOf(command.getQuantity()));

            TicketOrder order = buildOrder(command, orderNumber, totalAmount);
            List<TicketOrderItem> items = buildItems(command, orderNumber, unitPrice);
            OrderContext context = buildContext(command, totalAmount);

            orderTransactionalWriter.persistOrderAndStartSaga(order, items, context);

            idempotencyRedisRepository.rememberResult(userId, idempotencyKey, orderNumber);
            log.info("Accepted order {} - user {}, item {}, qty {}, amount {}",
                    orderNumber, userId, command.getTicketItemId(), command.getQuantity(), totalAmount);
            return PlaceOrderResult.accepted(orderNumber);

        } catch (Exception e) {
            // The order never reached the database, so no saga will run to compensate. Returning
            // the Redis stock here is the only thing that keeps those tickets sellable.
            log.error("Failed to persist order {} - returning reserved stock", orderNumber, e);
            stockRedisRepository.release(
                    command.getTicketItemId(), userId, command.getQuantity(), orderNumber);
            idempotencyRedisRepository.release(userId, idempotencyKey);
            throw e;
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
        // Passengers are optional, but when present the count must match, or the number of seats
        // charged and the number issued would differ.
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
                // Distinct from sold out: the data is missing, not the tickets. Selling with no
                // known ceiling would oversell the train, so refuse and make it loud.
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

    private List<TicketOrderItem> buildItems(PlaceOrderCommand command, String orderNumber, BigDecimal unitPrice) {
        List<TicketOrderItem> items = new ArrayList<>();
        if (command.getPassengers() == null) {
            return items;
        }
        for (PlaceOrderCommand.PassengerCommand passenger : command.getPassengers()) {
            items.add(new TicketOrderItem()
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
                    .setTicketPrice(unitPrice));
        }
        return items;
    }

    private OrderContext buildContext(PlaceOrderCommand command, BigDecimal totalAmount) {
        return new OrderContext()
                .setUserId(command.getUserId())
                .setTicketItemId(command.getTicketItemId())
                .setQuantity(command.getQuantity())
                .setTotalAmount(totalAmount)
                .setPaymentMethod(command.getPaymentMethod() == null ? "VNPAY" : command.getPaymentMethod())
                .setDeliveryMethod(command.getDeliveryMethod() == null ? "E_TICKET" : command.getDeliveryMethod())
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
            // The list view skips per-order payment/shipping/passenger lookups - for 50 orders
            // that would be 200 extra queries to render information nobody reads there.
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
