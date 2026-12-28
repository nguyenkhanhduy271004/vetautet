package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.application.model.trip.SaveTripCommand;
import com.vetautet.ddd.domain.model.valueobject.TripAdminRow;
import com.vetautet.ddd.grpc.order.AdminListTripsResponse;
import com.vetautet.ddd.grpc.order.AdminSaveTripRequest;
import com.vetautet.ddd.grpc.order.AdminTrip;
import com.vetautet.ddd.grpc.order.AdminTripClass;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Back-office trips. The rows come one per seat class, those of a trip next to each other. */
final class TripGrpcMapper {

    private TripGrpcMapper() {
    }

    static SaveTripCommand toCommand(AdminSaveTripRequest request) {
        return new SaveTripCommand(
                OrderGrpcMapper.toNullableLong(request.getId()),
                request.getOriginCode(),
                request.getDestinationCode(),
                request.getTrainName().trim(),
                LocalDateTime.parse(request.getDepartureTime()),
                LocalDateTime.parse(request.getArrivalTime()),
                Math.max(1, request.getDays()),
                request.getSeatClassesList().stream().map(c -> new SaveTripCommand.SeatClass(
                        OrderGrpcMapper.toNullableLong(c.getTicketItemId()), c.getSeatClass().trim(),
                        c.getSeatsTotal(), c.getPriceOriginal(), c.getPrice())).toList());
    }

    static AdminListTripsResponse toList(List<TripAdminRow> rows) {
        Map<Long, AdminTrip.Builder> trips = new LinkedHashMap<>();
        for (TripAdminRow row : rows) {
            trips.computeIfAbsent(row.getTripId(), id -> AdminTrip.newBuilder()
                            .setId(id)
                            .setTrainName(row.getTrainName())
                            .setDepartureTime(format(row.getDepartureTime()))
                            .setArrivalTime(format(row.getArrivalTime()))
                            .setOriginCode(row.getOriginCode())
                            .setOriginName(row.getOriginName())
                            .setDestinationCode(row.getDestinationCode())
                            .setDestinationName(row.getDestinationName())
                            .setCancelled(row.getStatus() == 0))
                    .addSeatClasses(AdminTripClass.newBuilder()
                            .setTicketItemId(row.getTicketItemId())
                            .setSeatClass(row.getSeatClass() == null ? "" : row.getSeatClass())
                            .setSeatsTotal(row.getSeatsTotal())
                            .setSeatsHeld(row.getSeatsHeld())
                            .setPriceOriginal(row.getPriceOriginal())
                            .setPrice(row.getPrice()));
        }
        return AdminListTripsResponse.newBuilder()
                .addAllTrips(trips.values().stream().map(AdminTrip.Builder::build).toList()).build();
    }

    /** proto3 has no null message: an unknown trip is the default one, with id 0. */
    static AdminTrip toOne(List<TripAdminRow> rows) {
        return rows.isEmpty() ? AdminTrip.getDefaultInstance() : toList(rows).getTrips(0);
    }

    private static String format(LocalDateTime value) {
        return value.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }
}
