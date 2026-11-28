package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.order.SeatMapEntryDTO;
import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.application.service.route.RouteSearchAppService;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.controller.config.AdminTokenServerInterceptor;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.grpc.order.AdminEnsurePartitionsResponse;
import com.vetautet.ddd.grpc.order.AdminGetSagaRequest;
import com.vetautet.ddd.grpc.order.AdminGetStockRequest;
import com.vetautet.ddd.grpc.order.AdminSagaInfo;
import com.vetautet.ddd.grpc.order.AdminStockInfo;
import com.vetautet.ddd.grpc.order.Empty;
import com.vetautet.ddd.grpc.order.GetOrderRequest;
import com.vetautet.ddd.grpc.order.GetSeatMapRequest;
import com.vetautet.ddd.grpc.order.GetTicketRequest;
import com.vetautet.ddd.grpc.order.ListStationsResponse;
import com.vetautet.ddd.grpc.order.ListTicketsRequest;
import com.vetautet.ddd.grpc.order.ListTicketsResponse;
import com.vetautet.ddd.grpc.order.ListUserOrdersRequest;
import com.vetautet.ddd.grpc.order.ListUserOrdersResponse;
import com.vetautet.ddd.grpc.order.OrderDetail;
import com.vetautet.ddd.grpc.order.OrderServiceGrpc;
import com.vetautet.ddd.grpc.order.PayOrderRequest;
import com.vetautet.ddd.grpc.order.PlaceOrderRequest;
import com.vetautet.ddd.grpc.order.PlaceOrderResponse;
import com.vetautet.ddd.grpc.order.PriceCalendarRequest;
import com.vetautet.ddd.grpc.order.PriceCalendarResponse;
import com.vetautet.ddd.grpc.order.SearchTripsRequest;
import com.vetautet.ddd.grpc.order.SearchTripsResponse;
import com.vetautet.ddd.grpc.order.SeatMapResponse;
import com.vetautet.ddd.grpc.order.TicketDetail;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.persistence.partition.MonthlyPartitionManager;
import io.grpc.stub.StreamObserver;
import lombok.extern.slf4j.Slf4j;
import net.devh.boot.grpc.server.service.GrpcService;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;

// gRPC-facing twin of OrderController / TicketCatalogController / SagaAdminController: same
// application-layer use cases, reached by the NestJS gateway instead of HTTP. Only this path adds
// the NestAuthGrpcClient existence check - the legacy HTTP endpoints are left exactly as they were.
@Slf4j
@GrpcService(interceptors = AdminTokenServerInterceptor.class)
public class OrderGrpcService extends OrderServiceGrpc.OrderServiceImplBase {

    private final OrderAppService orderAppService;
    private final TicketDetailAppService ticketDetailAppService;
    private final SagaDomainService sagaDomainService;
    private final StockRedisRepository stockRedisRepository;
    private final MonthlyPartitionManager monthlyPartitionManager;
    private final NestAuthGrpcClient nestAuthGrpcClient;
    private final RouteSearchAppService routeSearchAppService;

    public OrderGrpcService(OrderAppService orderAppService,
                            TicketDetailAppService ticketDetailAppService,
                            SagaDomainService sagaDomainService,
                            StockRedisRepository stockRedisRepository,
                            MonthlyPartitionManager monthlyPartitionManager,
                            NestAuthGrpcClient nestAuthGrpcClient,
                            RouteSearchAppService routeSearchAppService) {
        this.orderAppService = orderAppService;
        this.ticketDetailAppService = ticketDetailAppService;
        this.sagaDomainService = sagaDomainService;
        this.stockRedisRepository = stockRedisRepository;
        this.monthlyPartitionManager = monthlyPartitionManager;
        this.nestAuthGrpcClient = nestAuthGrpcClient;
        this.routeSearchAppService = routeSearchAppService;
    }

    @Override
    public void placeOrder(PlaceOrderRequest request, StreamObserver<PlaceOrderResponse> responseObserver) {
        if (!nestAuthGrpcClient.isUserActive(request.getUserId())) {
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
    public void getOrder(GetOrderRequest request, StreamObserver<OrderDetail> responseObserver) {
        OrderDetailDTO dto = orderAppService.getOrder(request.getOrderNumber());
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
        Integer stock = stockRedisRepository.getStock(request.getTicketItemId());
        responseObserver.onNext(OrderGrpcMapper.toStockInfo(request.getTicketItemId(), Map.of(
                "redisStock", stock == null ? -1 : stock,
                "warmed", stock != null)));
        responseObserver.onCompleted();
    }

    @Override
    public void adminEnsurePartitions(Empty request, StreamObserver<AdminEnsurePartitionsResponse> responseObserver) {
        log.info("[gRPC] Manual partition roll-forward requested");
        monthlyPartitionManager.ensureUpcomingPartitions();
        responseObserver.onNext(AdminEnsurePartitionsResponse.newBuilder()
                .setMessage("Monthly partitions ensured")
                .build());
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
