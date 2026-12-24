package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.order.SeatMapEntryDTO;
import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.application.service.admin.AdminReportAppService;
import com.vetautet.ddd.application.service.payment.OnlinePaymentService;
import com.vetautet.ddd.application.service.payment.PaymentCallbackResult;
import com.vetautet.ddd.application.service.promotion.PromotionAppService;
import com.vetautet.ddd.application.service.route.RouteSearchAppService;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.controller.config.AdminTokenServerInterceptor;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.grpc.order.AdminEnsurePartitionsResponse;
import com.vetautet.ddd.grpc.order.AdminGetSagaRequest;
import com.vetautet.ddd.grpc.order.AdminGetStockRequest;
import com.vetautet.ddd.grpc.order.AdminListOrdersRequest;
import com.vetautet.ddd.grpc.order.AdminListOrdersResponse;
import com.vetautet.ddd.grpc.order.AdminListPromotionsResponse;
import com.vetautet.ddd.grpc.order.AdminListSellableItemsResponse;
import com.vetautet.ddd.grpc.order.AdminOverviewRequest;
import com.vetautet.ddd.grpc.order.AdminOverviewResponse;
import com.vetautet.ddd.grpc.order.AdminPublishPromotionRequest;
import com.vetautet.ddd.grpc.order.AdminSagaInfo;
import com.vetautet.ddd.grpc.order.AdminSavePromotionRequest;
import com.vetautet.ddd.grpc.order.AdminStockInfo;
import com.vetautet.ddd.grpc.order.Empty;
import com.vetautet.ddd.grpc.order.GetOrderRequest;
import com.vetautet.ddd.grpc.order.GetSeatMapRequest;
import com.vetautet.ddd.grpc.order.GetTicketRequest;
import com.vetautet.ddd.grpc.order.ListPromotionsResponse;
import com.vetautet.ddd.grpc.order.ListStationsResponse;
import com.vetautet.ddd.grpc.order.ListTicketsRequest;
import com.vetautet.ddd.grpc.order.ListTicketsResponse;
import com.vetautet.ddd.grpc.order.ListUserOrdersRequest;
import com.vetautet.ddd.grpc.order.ListUserOrdersResponse;
import com.vetautet.ddd.grpc.order.OrderDetail;
import com.vetautet.ddd.grpc.order.OrderServiceGrpc;
import com.vetautet.ddd.grpc.order.PayOrderRequest;
import com.vetautet.ddd.grpc.order.PaymentCallbackRequest;
import com.vetautet.ddd.grpc.order.PaymentCallbackResponse;
import com.vetautet.ddd.grpc.order.PlaceOrderRequest;
import com.vetautet.ddd.grpc.order.PlaceOrderResponse;
import com.vetautet.ddd.grpc.order.PriceCalendarRequest;
import com.vetautet.ddd.grpc.order.PromotionId;
import com.vetautet.ddd.grpc.order.PromotionInfo;
import com.vetautet.ddd.grpc.order.PriceCalendarResponse;
import com.vetautet.ddd.grpc.order.GetTripRequest;
import com.vetautet.ddd.grpc.order.SearchTripsRequest;
import com.vetautet.ddd.grpc.order.TripSearchResult;
import com.vetautet.ddd.application.model.route.TripSearchResultDTO;
import io.grpc.Status;
import com.vetautet.ddd.grpc.order.SearchTripsResponse;
import com.vetautet.ddd.grpc.order.SeatMapResponse;
import com.vetautet.ddd.grpc.order.TicketDetail;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.port.PartitionMaintenancePort;
import io.grpc.stub.StreamObserver;
import lombok.extern.slf4j.Slf4j;
import net.devh.boot.grpc.server.service.GrpcService;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

// gRPC-facing twin of OrderController / TicketCatalogController / SagaAdminController: same
// application-layer use cases, reached by the NestJS gateway instead of HTTP. Only this path adds
// the AuthGrpcClient existence check - the legacy HTTP endpoints are left exactly as they were.
@Slf4j
@GrpcService(interceptors = AdminTokenServerInterceptor.class)
public class OrderGrpcService extends OrderServiceGrpc.OrderServiceImplBase {

    private final OrderAppService orderAppService;
    private final TicketDetailAppService ticketDetailAppService;
    private final SagaDomainService sagaDomainService;
    private final StockReservationPort stockReservation;
    private final PartitionMaintenancePort partitionMaintenance;
    private final AuthGrpcClient authGrpcClient;
    private final RouteSearchAppService routeSearchAppService;
    private final AdminReportAppService adminReportAppService;
    private final PromotionAppService promotionAppService;
    private final OnlinePaymentService onlinePaymentService;

    public OrderGrpcService(OrderAppService orderAppService,
                            TicketDetailAppService ticketDetailAppService,
                            SagaDomainService sagaDomainService,
                            StockReservationPort stockReservation,
                            PartitionMaintenancePort partitionMaintenance,
                            AuthGrpcClient authGrpcClient,
                            RouteSearchAppService routeSearchAppService,
                            AdminReportAppService adminReportAppService,
                            PromotionAppService promotionAppService,
                            OnlinePaymentService onlinePaymentService) {
        this.orderAppService = orderAppService;
        this.ticketDetailAppService = ticketDetailAppService;
        this.sagaDomainService = sagaDomainService;
        this.stockReservation = stockReservation;
        this.partitionMaintenance = partitionMaintenance;
        this.authGrpcClient = authGrpcClient;
        this.routeSearchAppService = routeSearchAppService;
        this.adminReportAppService = adminReportAppService;
        this.promotionAppService = promotionAppService;
        this.onlinePaymentService = onlinePaymentService;
    }

    @Override
    public void placeOrder(PlaceOrderRequest request, StreamObserver<PlaceOrderResponse> responseObserver) {
        if (!authGrpcClient.isUserActive(request.getUserId())) {
            responseObserver.onNext(OrderGrpcMapper.toResponse(
                    PlaceOrderResult.rejected("USER_NOT_ACTIVE", "User account not found or inactive")));
            responseObserver.onCompleted();
            return;
        }

        PlaceOrderCommand command = OrderGrpcMapper.toCommand(request);
        log.info("[gRPC] Place order request - user={} item={} qty={}",
                command.getUserId(), command.getTicketItemId(), command.getQuantity());
        PlaceOrderResult result = orderAppService.placeOrder(command);
        responseObserver.onNext(OrderGrpcMapper.toResponse(result));
        responseObserver.onCompleted();
    }

    @Override
    public void payOrder(PayOrderRequest request, StreamObserver<PlaceOrderResponse> responseObserver) {
        log.info("[gRPC] Pay order request - order={} user={}", request.getOrderNumber(), request.getUserId());
        PlaceOrderResult result = orderAppService.payOrder(request.getOrderNumber(), OrderGrpcMapper.toCommand(request));
        responseObserver.onNext(OrderGrpcMapper.toResponse(result));
        responseObserver.onCompleted();
    }

    @Override
    public void handlePaymentCallback(PaymentCallbackRequest request, StreamObserver<PaymentCallbackResponse> responseObserver) {
        PaymentCallbackResult result = onlinePaymentService.handleCallback(request.getProvider(), request.getParamsMap());
        log.info("[gRPC] {} callback - {} order={} paid={}",
                request.getProvider(), result.code(), result.orderNumber(), result.paid());
        responseObserver.onNext(PaymentCallbackResponse.newBuilder()
                .setCode(result.code().name())
                .setOrderNumber(result.orderNumber())
                .setPaid(result.paid())
                .setReturnUrl(result.returnUrl() == null ? "" : result.returnUrl())
                .build());
        responseObserver.onCompleted();
    }

    @Override
    public void getOrder(GetOrderRequest request, StreamObserver<OrderDetail> responseObserver) {
        OrderDetailDTO dto = orderAppService.getOrder(request.getOrderNumber());
        if (dto == null) {
            responseObserver.onError(Status.NOT_FOUND
                    .withDescription("Order " + request.getOrderNumber() + " not found")
                    .asRuntimeException());
            return;
        }
        responseObserver.onNext(OrderGrpcMapper.toProto(dto));
        responseObserver.onCompleted();
    }

    @Override
    public void listUserOrders(ListUserOrdersRequest request, StreamObserver<ListUserOrdersResponse> responseObserver) {
        int months = Math.min(request.getMonths() <= 0 ? 3 : request.getMonths(), 12);
        int limit = Math.min(request.getLimit() <= 0 ? 20 : request.getLimit(), 100);
        var orders = orderAppService.getOrdersOfUser(request.getUserId(), months, limit);

        ListUserOrdersResponse.Builder builder = ListUserOrdersResponse.newBuilder();
        for (OrderDetailDTO dto : orders) {
            builder.addOrders(OrderGrpcMapper.toProto(dto));
        }
        responseObserver.onNext(builder.build());
        responseObserver.onCompleted();
    }

    @Override
    public void listTickets(ListTicketsRequest request, StreamObserver<ListTicketsResponse> responseObserver) {
        ListTicketsResponse.Builder builder = ListTicketsResponse.newBuilder();
        for (TicketDetailDTO dto : ticketDetailAppService.listTickets()) {
            builder.addTickets(OrderGrpcMapper.toProto(dto));
        }
        responseObserver.onNext(builder.build());
        responseObserver.onCompleted();
    }

    @Override
    public void getTicket(GetTicketRequest request, StreamObserver<TicketDetail> responseObserver) {
        Long version = request.getVersion() == 0 ? null : request.getVersion();
        TicketDetailDTO dto = ticketDetailAppService.getTicketDetailById(request.getTicketId(), version);
        responseObserver.onNext(OrderGrpcMapper.toProto(dto));
        responseObserver.onCompleted();
    }

    @Override
    public void adminGetSaga(AdminGetSagaRequest request, StreamObserver<AdminSagaInfo> responseObserver) {
        SagaInstance saga = sagaDomainService.findByOrderNumber(request.getOrderNumber());
        if (saga == null) {
            responseObserver.onNext(AdminSagaInfo.newBuilder().setFound(false).build());
        } else {
            responseObserver.onNext(OrderGrpcMapper.toSagaInfo(Map.of(
                    "found", true,
                    "sagaId", saga.getSagaId(),
                    "orderNumber", saga.getOrderNumber(),
                    "step", saga.currentStepEnum().name(),
                    "status", saga.statusEnum().name(),
                    "version", saga.getVersion(),
                    "lastError", saga.getLastError() == null ? "" : saga.getLastError(),
                    "updatedAt", String.valueOf(saga.getUpdatedAt()))));
        }
        responseObserver.onCompleted();
    }

    @Override
    public void adminGetStock(AdminGetStockRequest request, StreamObserver<AdminStockInfo> responseObserver) {
        Integer stock = stockReservation.getStock(request.getTicketItemId());
        responseObserver.onNext(OrderGrpcMapper.toStockInfo(request.getTicketItemId(), Map.of(
                "redisStock", stock == null ? -1 : stock,
                "warmed", stock != null)));
        responseObserver.onCompleted();
    }

    @Override
    public void adminEnsurePartitions(Empty request, StreamObserver<AdminEnsurePartitionsResponse> responseObserver) {
        log.info("[gRPC] Manual partition roll-forward requested");
        partitionMaintenance.ensureUpcomingPartitions();
        responseObserver.onNext(AdminEnsurePartitionsResponse.newBuilder()
                .setMessage("Monthly partitions ensured")
                .build());
        responseObserver.onCompleted();
    }

    @Override
    public void adminGetOverview(AdminOverviewRequest request, StreamObserver<AdminOverviewResponse> responseObserver) {
        answer(responseObserver, () -> AdminReportGrpcMapper.toProto(adminReportAppService.overview(
                LocalDate.parse(request.getFrom()), LocalDate.parse(request.getTo()))));
    }

    @Override
    public void adminListOrders(AdminListOrdersRequest request, StreamObserver<AdminListOrdersResponse> responseObserver) {
        answer(responseObserver, () -> AdminReportGrpcMapper.toProto(
                adminReportAppService.orders(AdminReportGrpcMapper.toQuery(request))));
    }

    @Override
    public void adminListPromotions(Empty request, StreamObserver<AdminListPromotionsResponse> responseObserver) {
        answer(responseObserver, () -> AdminListPromotionsResponse.newBuilder()
                .addAllPromotions(promotionAppService.list().stream().map(PromotionGrpcMapper::toProto).toList())
                .build());
    }

    @Override
    public void adminGetPromotion(PromotionId request, StreamObserver<PromotionInfo> responseObserver) {
        answer(responseObserver, () -> PromotionGrpcMapper.toProto(promotionAppService.get(request.getId())));
    }

    @Override
    public void adminSavePromotion(AdminSavePromotionRequest request, StreamObserver<PromotionInfo> responseObserver) {
        answer(responseObserver, () -> PromotionGrpcMapper.toProto(promotionAppService.save(
                PromotionGrpcMapper.toPromotion(request), request.getTicketItemIdsList())));
    }

    @Override
    public void adminPublishPromotion(AdminPublishPromotionRequest request, StreamObserver<PromotionInfo> responseObserver) {
        answer(responseObserver, () -> PromotionGrpcMapper.toProto(
                promotionAppService.setPublished(request.getId(), request.getPublished())));
    }

    @Override
    public void adminDeletePromotion(PromotionId request, StreamObserver<Empty> responseObserver) {
        answer(responseObserver, () -> {
            promotionAppService.delete(request.getId());
            return Empty.getDefaultInstance();
        });
    }

    @Override
    public void adminListSellableItems(Empty request, StreamObserver<AdminListSellableItemsResponse> responseObserver) {
        answer(responseObserver, () -> AdminListSellableItemsResponse.newBuilder()
                .addAllItems(promotionAppService.sellableItems().stream().map(PromotionGrpcMapper::toProto).toList())
                .build());
    }

    /** Public, like the catalog reads below. */
    @Override
    public void listPromotions(Empty request, StreamObserver<ListPromotionsResponse> responseObserver) {
        answer(responseObserver, () -> ListPromotionsResponse.newBuilder()
                .addAllPromotions(promotionAppService.listPublic().stream().map(PromotionGrpcMapper::toProto).toList())
                .build());
    }

    /** Bad dates, statuses or ranges are the caller's mistake, not an internal error. */
    private static <T> void answer(StreamObserver<T> responseObserver, Supplier<T> report) {
        T response;
        try {
            response = report.get();
        } catch (IllegalArgumentException | DateTimeParseException e) {
            responseObserver.onError(Status.INVALID_ARGUMENT.withDescription(e.getMessage()).asRuntimeException());
            return;
        }
        responseObserver.onNext(response);
        responseObserver.onCompleted();
    }

    // ---- Real route/schedule/seat catalog: public, unauthenticated reads (not in
    // AdminTokenServerInterceptor's ADMIN_METHODS set, so no x-admin-token is required). ----

    @Override
    public void listStations(Empty request, StreamObserver<ListStationsResponse> responseObserver) {
        responseObserver.onNext(OrderGrpcMapper.toListStationsResponse(routeSearchAppService.listStations()));
        responseObserver.onCompleted();
    }

    @Override
    public void searchTrips(SearchTripsRequest request, StreamObserver<SearchTripsResponse> responseObserver) {
        LocalDate date = OrderGrpcMapper.toLocalDate(request.getDate());
        if (date == null) {
            responseObserver.onNext(SearchTripsResponse.newBuilder()
                    .setTotal(0)
                    .setPage(request.getPage() <= 0 ? 1 : request.getPage())
                    .setLimit(request.getLimit())
                    .build());
            responseObserver.onCompleted();
            return;
        }

        log.info("[gRPC] Search trips - {} -> {} on {}",
                request.getOriginCode(), request.getDestinationCode(), request.getDate());
        SearchTripsResultDTO result = routeSearchAppService.searchTrips(
                request.getOriginCode(),
                request.getDestinationCode(),
                date,
                request.getPage(),
                request.getLimit(),
                request.getSeatClass(),
                OrderGrpcMapper.toNullableLong(request.getMinPrice()),
                OrderGrpcMapper.toNullableLong(request.getMaxPrice()),
                request.getTimeOfDay(),
                request.getSort());
        responseObserver.onNext(OrderGrpcMapper.toProto(result));
        responseObserver.onCompleted();
    }

    @Override
    public void getTrip(GetTripRequest request, StreamObserver<TripSearchResult> responseObserver) {
        TripSearchResultDTO trip = routeSearchAppService.getTrip(request.getTripId());
        if (trip == null) {
            responseObserver.onError(Status.NOT_FOUND
                    .withDescription("Trip " + request.getTripId() + " not found")
                    .asRuntimeException());
            return;
        }
        responseObserver.onNext(OrderGrpcMapper.toProto(trip));
        responseObserver.onCompleted();
    }

    @Override
    public void getPriceCalendar(PriceCalendarRequest request, StreamObserver<PriceCalendarResponse> responseObserver) {
        YearMonth month = OrderGrpcMapper.toYearMonth(request.getMonth());
        if (month == null) {
            responseObserver.onNext(PriceCalendarResponse.newBuilder().build());
            responseObserver.onCompleted();
            return;
        }

        List<PriceCalendarEntryDTO> entries = routeSearchAppService.getPriceCalendar(
                request.getOriginCode(), request.getDestinationCode(), month);
        responseObserver.onNext(OrderGrpcMapper.toPriceCalendarResponse(entries));
        responseObserver.onCompleted();
    }

    @Override
    public void getSeatMap(GetSeatMapRequest request, StreamObserver<SeatMapResponse> responseObserver) {
        List<SeatMapEntryDTO> seats = orderAppService.getSeatMap(request.getTicketItemId());
        responseObserver.onNext(OrderGrpcMapper.toSeatMapResponse(seats));
        responseObserver.onCompleted();
    }
}
