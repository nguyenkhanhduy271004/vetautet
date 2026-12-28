package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.domain.model.enums.PassengerType;

import com.vetautet.ddd.grpc.order.CheckTicketResponse;
import com.vetautet.ddd.grpc.order.ExchangeQuoteResponse;
import com.vetautet.ddd.grpc.order.Fare;
import com.vetautet.ddd.application.model.order.CheckInResult;
import com.vetautet.ddd.application.model.order.ExchangeQuote;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.order.CancellationResult;
import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.model.route.SeatClassOptionDTO;
import com.vetautet.ddd.application.model.route.StationDTO;
import com.vetautet.ddd.application.model.route.TripSearchResultDTO;
import com.vetautet.ddd.grpc.order.CancellationResponse;
import com.vetautet.ddd.grpc.order.AdminSagaInfo;
import com.vetautet.ddd.grpc.order.AdminStockInfo;
import com.vetautet.ddd.grpc.order.ListStationsResponse;
import com.vetautet.ddd.grpc.order.OrderDetail;
import com.vetautet.ddd.grpc.order.Passenger;
import com.vetautet.ddd.grpc.order.PassengerDetail;
import com.vetautet.ddd.grpc.order.PayOrderRequest;
import com.vetautet.ddd.grpc.order.PlaceOrderRequest;
import com.vetautet.ddd.grpc.order.PlaceOrderResponse;
import com.vetautet.ddd.grpc.order.PriceCalendarEntry;
import com.vetautet.ddd.grpc.order.PriceCalendarResponse;
import com.vetautet.ddd.grpc.order.SearchTripsResponse;
import com.vetautet.ddd.grpc.order.SeatClassOption;
import com.vetautet.ddd.grpc.order.SeatInfo;
import com.vetautet.ddd.grpc.order.SeatMapResponse;
import com.vetautet.ddd.grpc.order.StationInfo;
import com.vetautet.ddd.grpc.order.TicketDetail;
import com.vetautet.ddd.grpc.order.TripSearchResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.stream.Collectors;

// Wire format: timestamps as ISO-8601 strings (empty = unset), money as decimal strings - keeps
// the proto free of float precision issues and lets either side reuse its native date/decimal types.
final class OrderGrpcMapper {

    private OrderGrpcMapper() {
    }

    static PlaceOrderCommand toCommand(PlaceOrderRequest req) {
        return new PlaceOrderCommand()
                .setUserId(req.getUserId())
                .setTicketItemId(req.getTicketItemId())
                .setQuantity(req.getQuantity())
                .setExpectedUnitPrice(toNullableLong(req.getExpectedUnitPrice()))
                .setExpectedTotal(toNullableLong(req.getExpectedTotal()))
                .setPairedWith(blankToNull(req.getPairedWith()))
                .setIdempotencyKey(req.getIdempotencyKey())
                .setPaymentMethod(blankToNull(req.getPaymentMethod()))
                .setDeliveryMethod(blankToNull(req.getDeliveryMethod()))
                .setRecipientName(req.getRecipientName())
                .setRecipientContact(req.getRecipientContact())
                .setTerminalId(blankToNull(req.getTerminalId()))
                .setOrderNotes(blankToNull(req.getOrderNotes()))
                .setPassengers(req.getPassengersList().stream().map(OrderGrpcMapper::toPassengerCommand).collect(Collectors.toList()));
    }

    private static PlaceOrderCommand.PassengerCommand toPassengerCommand(Passenger p) {
        return new PlaceOrderCommand.PassengerCommand()
                .setPassengerName(p.getPassengerName())
                .setPassengerId(p.getPassengerId())
                .setDepartureStation(p.getDepartureStation())
                .setArrivalStation(p.getArrivalStation())
                .setDepartureTime(blankToNull(p.getDepartureTime()))
                .setSeatClass(p.getSeatClass())
                .setPassengerType(blankToNull(p.getPassengerType()))
                .setSeatNumber(blankToNull(p.getSeatNumber()));
    }

    static PayOrderCommand toCommand(PayOrderRequest req) {
        return new PayOrderCommand()
                .setUserId(req.getUserId())
                .setPaymentMethod(req.getPaymentMethod())
                .setClientIp(req.getClientIp())
                .setLocale(req.getLocale())
                .setCallbackBaseUrl(req.getCallbackBaseUrl())
                .setReturnUrl(req.getReturnUrl());
    }

    static PlaceOrderResponse toResponse(PlaceOrderResult result) {
        return PlaceOrderResponse.newBuilder()
                .setAccepted(result.isAccepted())
                .setOrderNumber(nullToEmpty(result.getOrderNumber()))
                .setFailureCode(nullToEmpty(result.getFailureCode()))
                .setMessage(nullToEmpty(result.getMessage()))
                .setPaymentDeadline(formatDateTime(result.getPaymentDeadline()))
                .setPaymentUrl(nullToEmpty(result.getPaymentUrl()))
                .build();
    }

    static CancellationResponse toProto(CancellationResult result) {
        return CancellationResponse.newBuilder()
                .setAccepted(result.accepted())
                .setFailureCode(nullToEmpty(result.failureCode()))
                .setFeePercent(result.feePercent())
                .setFeeAmount(formatDecimal(result.feeAmount()))
                .setRefundAmount(formatDecimal(result.refundAmount()))
                .build();
    }

    static ExchangeQuoteResponse toProto(ExchangeQuote quote) {
        ExchangeQuoteResponse.Builder builder = ExchangeQuoteResponse.newBuilder()
                .setAccepted(quote.accepted())
                .setFailureCode(nullToEmpty(quote.failureCode()));
        return quote.accepted() ? builder.setFeeAmount(formatDecimal(quote.fee()))
                .setDifference(formatDecimal(quote.difference()))
                .setTotal(formatDecimal(quote.total())).build() : builder.build();
    }

    static CheckTicketResponse toProto(CheckInResult result) {
        CheckTicketResponse.Builder builder = CheckTicketResponse.newBuilder()
                .setFailureCode(nullToEmpty(result.failureCode()))
                .setOrderStatus(nullToEmpty(result.orderStatus()))
                .setTrainName(nullToEmpty(result.trainName()))
                .setUsedAt(formatDateTime(result.usedAt()));
        TicketOrderItem ticket = result.ticket();
        if (ticket != null) {
            builder.setPassenger(PassengerDetail.newBuilder()
                    .setPassengerName(nullToEmpty(ticket.getPassengerName()))
                    .setPassengerId(nullToEmpty(ticket.getPassengerId()))
                    .setPassengerType(nullToEmpty(ticket.getPassengerType()))
                    .setDepartureStation(nullToEmpty(ticket.getDepartureStation()))
                    .setArrivalStation(nullToEmpty(ticket.getArrivalStation()))
                    .setDepartureTime(formatDateTime(ticket.getDepartureTime()))
                    .setSeatClass(nullToEmpty(ticket.getSeatClass()))
                    .setSeatNumber(nullToEmpty(ticket.getSeatNumber()))
                    .setExchangedTo(nullToEmpty(ticket.getExchangedTo())));
        }
        return builder.build();
    }

    static OrderDetail toProto(OrderDetailDTO dto) {
        OrderDetail.Builder builder = OrderDetail.newBuilder()
                .setOrderNumber(nullToEmpty(dto.getOrderNumber()))
                .setUserId(dto.getUserId() == null ? 0 : dto.getUserId())
                .setTicketItemId(dto.getTicketItemId() == null ? 0 : dto.getTicketItemId())
                .setQuantity(dto.getQuantity())
                .setTotalAmount(formatDecimal(dto.getTotalAmount()))
                .setTerminalId(nullToEmpty(dto.getTerminalId()))
                .setOrderDate(formatDateTime(dto.getOrderDate()))
                .setOrderNotes(nullToEmpty(dto.getOrderNotes()))
                .setPaymentDeadline(formatDateTime(dto.getPaymentDeadline()))
                .setStatus(nullToEmpty(dto.getStatus()))
                .setSagaStep(nullToEmpty(dto.getSagaStep()))
                .setSagaStatus(nullToEmpty(dto.getSagaStatus()))
                .setPaymentStatus(nullToEmpty(dto.getPaymentStatus()))
                .setPaymentMethod(nullToEmpty(dto.getPaymentMethod()))
                .setShippingStatus(nullToEmpty(dto.getShippingStatus()))
                .setTrackingCode(nullToEmpty(dto.getTrackingCode()))
                .setRecipientName(nullToEmpty(dto.getRecipientName()))
                .setRecipientContact(nullToEmpty(dto.getRecipientContact()))
                .setPairedOrder(nullToEmpty(dto.getPairedOrder()))
                .setExchangeOf(nullToEmpty(dto.getExchangeOf()))
                .setRefundAmount(formatDecimal(dto.getRefundAmount()));

        if (dto.getPassengers() != null) {
            for (OrderDetailDTO.PassengerDTO p : dto.getPassengers()) {
                builder.addPassengers(PassengerDetail.newBuilder()
                        .setPassengerName(nullToEmpty(p.getPassengerName()))
                        .setPassengerId(nullToEmpty(p.getPassengerId()))
                        .setDepartureStation(nullToEmpty(p.getDepartureStation()))
                        .setArrivalStation(nullToEmpty(p.getArrivalStation()))
                        .setDepartureTime(formatDateTime(p.getDepartureTime()))
                        .setSeatClass(nullToEmpty(p.getSeatClass()))
                        .setSeatNumber(nullToEmpty(p.getSeatNumber()))
                        .setTicketPrice(formatDecimal(p.getTicketPrice()))
                        .setPassengerType(nullToEmpty(p.getPassengerType()))
                        .setReturnedAt(formatDateTime(p.getReturnedAt()))
                        .setRefundAmount(formatDecimal(p.getRefundAmount()))
                        .setExchangedTo(nullToEmpty(p.getExchangedTo()))
                        .setUsedAt(formatDateTime(p.getUsedAt()))
                        .build());
            }
        }

        return builder.build();
    }

    static TicketDetail toProto(TicketDetailDTO dto) {
        return TicketDetail.newBuilder()
                .setId(dto.getId() == null ? 0 : dto.getId())
                .setName(nullToEmpty(dto.getName()))
                .setDescription(nullToEmpty(dto.getDescription()))
                .setStockInitial(dto.getStockInitial())
                .setStockAvailable(dto.getStockAvailable())
                .setStockPrepared(dto.isStockPrepared())
                .setPriceOriginal(dto.getPriceOriginal() == null ? 0 : dto.getPriceOriginal())
                .setPriceFlash(dto.getPriceFlash() == null ? 0 : dto.getPriceFlash())
                .setSaleStartTime(dto.getSaleStartTime() == null ? "" : dto.getSaleStartTime().toInstant().toString())
                .setSaleEndTime(dto.getSaleEndTime() == null ? "" : dto.getSaleEndTime().toInstant().toString())
                .setStatus(dto.getStatus())
                .setActivityId(dto.getActivityId() == null ? 0 : dto.getActivityId())
                .setUpdatedAt(dto.getUpdatedAt() == null ? "" : dto.getUpdatedAt().toInstant().toString())
                .setCreatedAt(dto.getCreatedAt() == null ? "" : dto.getCreatedAt().toInstant().toString())
                .setVersion(dto.getVersion() == null ? 0 : dto.getVersion())
                .build();
    }

    static AdminSagaInfo toSagaInfo(Map<String, Object> saga) {
        AdminSagaInfo.Builder builder = AdminSagaInfo.newBuilder()
                .setFound((Boolean) saga.getOrDefault("found", false));
        if (Boolean.TRUE.equals(saga.get("found"))) {
            builder.setSagaId(String.valueOf(saga.get("sagaId")))
                    .setOrderNumber(String.valueOf(saga.get("orderNumber")))
                    .setStep(String.valueOf(saga.get("step")))
                    .setStatus(String.valueOf(saga.get("status")))
                    .setVersion(saga.get("version") == null ? 0 : ((Number) saga.get("version")).longValue())
                    .setLastError(String.valueOf(saga.getOrDefault("lastError", "")))
                    .setUpdatedAt(String.valueOf(saga.getOrDefault("updatedAt", "")));
        }
        return builder.build();
    }

    static AdminStockInfo toStockInfo(Long ticketItemId, Map<String, Object> stock) {
        return AdminStockInfo.newBuilder()
                .setTicketItemId(ticketItemId)
                .setRedisStock(((Number) stock.getOrDefault("redisStock", -1)).intValue())
                .setWarmed((Boolean) stock.getOrDefault("warmed", false))
                .build();
    }

    private static String formatDateTime(LocalDateTime value) {
        return value == null ? "" : value.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }

    private static String formatDecimal(BigDecimal value) {
        return value == null ? "" : value.toPlainString();
    }

    /**
     * proto3 has no null: an unset string arrives as "". The application layer treats null as
     * "not given" (defaults, LocalDateTime.parse guards), so blanks must become null here.
     * Only for fields that are nullable end to end: departure/arrival station and seat class are
     * NOT NULL columns and keep "" when the client sends nothing.
     */
    static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    // ---- Route/schedule/seat catalog (ListStations/SearchTrips/GetPriceCalendar) ----

    static ListStationsResponse toListStationsResponse(java.util.List<StationDTO> stations) {
        ListStationsResponse.Builder builder = ListStationsResponse.newBuilder();
        for (StationDTO station : stations) {
            builder.addStations(StationInfo.newBuilder()
                    .setId(station.getId() == null ? 0 : station.getId())
                    .setCode(nullToEmpty(station.getCode()))
                    .setName(nullToEmpty(station.getName()))
                    .setRegion(nullToEmpty(station.getRegion()))
                    .build());
        }
        return builder.build();
    }

    static LocalDate toLocalDate(String isoDate) {
        return (isoDate == null || isoDate.isBlank()) ? null : LocalDate.parse(isoDate);
    }

    static YearMonth toYearMonth(String isoMonth) {
        return (isoMonth == null || isoMonth.isBlank()) ? null : YearMonth.parse(isoMonth);
    }

    static Long toNullableLong(long value) {
        return value <= 0 ? null : value;
    }

    static SearchTripsResponse toProto(SearchTripsResultDTO dto) {
        SearchTripsResponse.Builder builder = SearchTripsResponse.newBuilder()
                .setTotal(dto.getTotal())
                .setPage(dto.getPage())
                .setLimit(dto.getLimit());
        for (TripSearchResultDTO trip : dto.getTrips()) {
            builder.addTrips(toProto(trip));
        }
        return builder.build();
    }

    static TripSearchResult toProto(TripSearchResultDTO trip) {
        TripSearchResult.Builder builder = TripSearchResult.newBuilder()
                .setTripId(trip.getTripId() == null ? 0 : trip.getTripId())
                .setTrainName(nullToEmpty(trip.getTrainName()))
                .setDepartureTime(formatDateTime(trip.getDepartureTime()))
                .setArrivalTime(formatDateTime(trip.getArrivalTime()))
                .setOriginCode(nullToEmpty(trip.getOriginCode()))
                .setOriginName(nullToEmpty(trip.getOriginName()))
                .setDestinationCode(nullToEmpty(trip.getDestinationCode()))
                .setDestinationName(nullToEmpty(trip.getDestinationName()))
                .setLowestPrice(trip.getLowestPrice() == null ? 0 : trip.getLowestPrice());

        if (trip.getSeatClasses() != null) {
            for (SeatClassOptionDTO seatClass : trip.getSeatClasses()) {
                builder.addSeatClasses(SeatClassOption.newBuilder()
                        .setTicketItemId(seatClass.getTicketItemId() == null ? 0 : seatClass.getTicketItemId())
                        .setSeatClass(nullToEmpty(seatClass.getSeatClass()))
                        .setPriceOriginal(seatClass.getPriceOriginal() == null ? 0 : seatClass.getPriceOriginal())
                        .setPriceFlash(seatClass.getPriceFlash() == null ? 0 : seatClass.getPriceFlash())
                        .setRegularPrice(seatClass.getRegularPrice() == null ? 0 : seatClass.getRegularPrice())
                        .setStockAvailable(seatClass.getStockAvailable())
                        .setPromotionName(nullToEmpty(seatClass.getPromotionName()))
                        .setPromotionEndsAt(formatDateTime(seatClass.getPromotionEndsAt()))
                        .setPromotionTicketsLeft(seatClass.getPromotionTicketsLeft() == null ? 0 : seatClass.getPromotionTicketsLeft())
                        .addAllFares(seatClass.getFares().entrySet().stream().map(fare -> Fare.newBuilder()
                                .setPassengerType(fare.getKey()).setPrice(fare.getValue())
                                .setRegularPrice(PassengerType.of(fare.getKey()).price(seatClass.getRegularPrice(), null)).build()).toList())
                        .build());
            }
        }
        return builder.build();
    }

    static PriceCalendarResponse toPriceCalendarResponse(java.util.List<PriceCalendarEntryDTO> entries) {
        PriceCalendarResponse.Builder builder = PriceCalendarResponse.newBuilder();
        for (PriceCalendarEntryDTO entry : entries) {
            builder.addEntries(PriceCalendarEntry.newBuilder()
                    .setDate(entry.getDate() == null ? "" : entry.getDate().toString())
                    .setLowestPrice(entry.getLowestPrice() == null ? 0 : entry.getLowestPrice())
                    .build());
        }
        return builder.build();
    }

    static SeatMapResponse toSeatMapResponse(java.util.List<com.vetautet.ddd.application.model.order.SeatMapEntryDTO> seats) {
        SeatMapResponse.Builder builder = SeatMapResponse.newBuilder();
        for (com.vetautet.ddd.application.model.order.SeatMapEntryDTO seat : seats) {
            builder.addSeats(SeatInfo.newBuilder()
                    .setSeatNumber(nullToEmpty(seat.getSeatNumber()))
                    .setAvailable(seat.isAvailable())
                    .build());
        }
        return builder.build();
    }
}
