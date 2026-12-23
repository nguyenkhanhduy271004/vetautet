package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.application.model.admin.AdminOrderPageDTO;
import com.vetautet.ddd.application.model.admin.AdminOrderQuery;
import com.vetautet.ddd.application.model.admin.AdminOverviewDTO;
import com.vetautet.ddd.domain.model.enums.OrderStatus;
import com.vetautet.ddd.domain.model.enums.PaymentStatus;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.valueobject.AdminOrderRow;
import com.vetautet.ddd.domain.model.valueobject.OrderAttention;
import com.vetautet.ddd.domain.model.valueobject.SalesTotals;
import com.vetautet.ddd.grpc.order.AdminDailySales;
import com.vetautet.ddd.grpc.order.AdminListOrdersRequest;
import com.vetautet.ddd.grpc.order.AdminListOrdersResponse;
import com.vetautet.ddd.grpc.order.AdminOrderAttention;
import com.vetautet.ddd.grpc.order.AdminOrderSummary;
import com.vetautet.ddd.grpc.order.AdminOverviewResponse;
import com.vetautet.ddd.grpc.order.AdminRouteSales;
import com.vetautet.ddd.grpc.order.AdminSalesTotals;
import com.vetautet.ddd.grpc.order.AdminStatusCount;
import com.vetautet.ddd.grpc.order.AdminTripOccupancy;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

final class AdminReportGrpcMapper {

    private AdminReportGrpcMapper() {
    }

    static AdminOrderQuery toQuery(AdminListOrdersRequest request) {
        String status = OrderGrpcMapper.blankToNull(request.getStatus());
        return new AdminOrderQuery(
                OrderGrpcMapper.toLocalDate(request.getFrom()),
                OrderGrpcMapper.toLocalDate(request.getTo()),
                status == null ? null : OrderStatus.valueOf(status),
                request.getNeedsAttention(),
                OrderGrpcMapper.blankToNull(request.getKeyword()),
                OrderGrpcMapper.toNullableLong(request.getUserId()),
                request.getPage(),
                request.getLimit());
    }

    static AdminOverviewResponse toProto(AdminOverviewDTO overview) {
        AdminOverviewResponse.Builder builder = AdminOverviewResponse.newBuilder()
                .setCurrent(toProto(overview.current()))
                .setPrevious(toProto(overview.previous()))
                .setAttention(toProto(overview.attention()));
        overview.daily().forEach(day -> builder.addDaily(AdminDailySales.newBuilder()
                .setDate(day.getDate().toString())
                .setRevenue(day.getRevenue())
                .setPaidOrders(day.getPaidOrders())
                .setTicketsSold(day.getTicketsSold())));
        overview.statuses().forEach(count -> builder.addStatuses(AdminStatusCount.newBuilder()
                .setStatus(OrderStatus.fromCode(count.getStatus()).name())
                .setTotal(count.getTotal())));
        overview.routes().forEach(route -> builder.addRoutes(AdminRouteSales.newBuilder()
                .setOriginCode(text(route.getOriginCode()))
                .setOriginName(text(route.getOriginName()))
                .setDestinationCode(text(route.getDestinationCode()))
                .setDestinationName(text(route.getDestinationName()))
                .setRevenue(route.getRevenue())
                .setTicketsSold(route.getTicketsSold())));
        overview.upcomingTrips().forEach(trip -> builder.addUpcomingTrips(AdminTripOccupancy.newBuilder()
                .setTripId(trip.getTripId())
                .setTrainName(text(trip.getTrainName()))
                .setDepartureTime(text(trip.getDepartureTime()))
                .setOriginName(text(trip.getOriginName()))
                .setDestinationName(text(trip.getDestinationName()))
                .setSeatsTotal(trip.getSeatsTotal())
                .setSeatsHeld(trip.getSeatsHeld())));
        return builder.build();
    }

    static AdminListOrdersResponse toProto(AdminOrderPageDTO page) {
        AdminListOrdersResponse.Builder builder = AdminListOrdersResponse.newBuilder()
                .setTotal(page.total())
                .setPage(page.page())
                .setLimit(page.limit());
        page.orders().forEach(order -> builder.addOrders(toProto(order)));
        return builder.build();
    }

    private static AdminOrderSummary toProto(AdminOrderRow order) {
        return AdminOrderSummary.newBuilder()
                .setOrderNumber(order.getOrderNumber())
                .setUserId(order.getUserId())
                .setQuantity(order.getQuantity())
                .setTotalAmount(order.getTotalAmount().longValue())
                .setOrderDate(text(order.getOrderDate()))
                .setStatus(OrderStatus.fromCode(order.getStatus()).name())
                .setPaymentStatus(order.getPaymentStatus() == null
                        ? "" : PaymentStatus.fromCode(order.getPaymentStatus()).name())
                .setPaymentMethod(text(order.getPaymentMethod()))
                .setSagaStatus(order.getSagaStatus() == null
                        ? "" : SagaStatus.fromCode(order.getSagaStatus()).name())
                .setTicketName(text(order.getTicketName()))
                .setTrainName(text(order.getTrainName()))
                .setDepartureTime(text(order.getDepartureTime()))
                .setOriginName(text(order.getOriginName()))
                .setDestinationName(text(order.getDestinationName()))
                .build();
    }

    private static AdminSalesTotals toProto(SalesTotals totals) {
        return AdminSalesTotals.newBuilder()
                .setRevenue(totals.getRevenue())
                .setPaidOrders(totals.getPaidOrders())
                .setTicketsSold(totals.getTicketsSold())
                .setPlacedOrders(totals.getPlacedOrders())
                .build();
    }

    private static AdminOrderAttention toProto(OrderAttention attention) {
        return AdminOrderAttention.newBuilder()
                .setPaidWithoutTicket(attention.getPaidWithoutTicket())
                .setCompensationFailed(attention.getCompensationFailed())
                .setStuck(attention.getStuck())
                .build();
    }

    private static String text(String value) {
        return value == null ? "" : value;
    }

    private static String text(LocalDateTime value) {
        return value == null ? "" : value.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }
}
