package com.vetautet.ddd.application.service.trip;

import com.vetautet.ddd.application.model.trip.SaveTripCommand;
import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.TripAdminRow;
import com.vetautet.ddd.domain.repository.TripAdminRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

/**
 * Timetable and prices. Mistakes are reported as IllegalArgumentException with a code the gateway translates.
 * A new trip can be booked once WarmupDataBeforeEvent has loaded its seats, within a minute.
 */
@Service
@Slf4j
public class TripAdminService {

    static final int MAX_DAYS = 60;
    private static final int MAX_SEATS = 200;
    private static final int MAX_CLASSES = 6;
    private static final int LIST_LIMIT = 200;
    private static final int NAME_LENGTH = 50; // ticket_item.name

    private final TripAdminRepository trips;

    public TripAdminService(TripAdminRepository trips) {
        this.trips = trips;
    }

    public List<TripAdminRow> list(LocalDate from, LocalDate to, String originCode, String destinationCode) {
        return trips.findTrips(from.atStartOfDay(), to.plusDays(1).atStartOfDay(), originCode, destinationCode, LIST_LIMIT);
    }

    public List<TripAdminRow> get(Long tripId) {
        return trips.findTrip(tripId);
    }

    /** @return the rows of the trip, or of the first one when several days were created */
    @Transactional(rollbackFor = Exception.class)
    public List<TripAdminRow> save(SaveTripCommand command) {
        require(!command.trainName().isBlank() && command.trainName().length() <= 20, "TRIP_INVALID");
        require(command.arrival().isAfter(command.departure()), "TRIP_ARRIVAL_BEFORE_DEPARTURE");
        require(!command.seatClasses().isEmpty() && command.seatClasses().size() <= MAX_CLASSES, "TRIP_INVALID");
        for (SaveTripCommand.SeatClass seatClass : command.seatClasses()) {
            require(seatClass.price() > 0 && seatClass.priceOriginal() >= seatClass.price(), "TRIP_PRICE_INVALID");
        }
        return trips.findTrip(command.id() == null ? create(command) : update(command));
    }

    private Long create(SaveTripCommand command) {
        require(command.departure().isAfter(LocalDateTime.now()), "TRIP_IN_THE_PAST");
        require(command.days() >= 1 && command.days() <= MAX_DAYS, "TRIP_INVALID");
        for (SaveTripCommand.SeatClass seatClass : command.seatClasses()) {
            require(!seatClass.name().isBlank() && seatClass.name().length() <= 20
                    && seatClass.seats() >= 1 && seatClass.seats() <= MAX_SEATS, "TRIP_INVALID");
        }
        require(command.seatClasses().stream().map(SaveTripCommand.SeatClass::name).distinct().count()
                == command.seatClasses().size(), "TRIP_INVALID");
        Long routeId = trips.routeBetween(command.originCode(), command.destinationCode());
        require(routeId != null, "TRIP_INVALID");

        Long first = null;
        for (int day = 0; day < command.days(); day++) {
            LocalDateTime departure = command.departure().plusDays(day);
            require(!trips.tripExists(routeId, command.trainName(), departure), "TRIP_EXISTS");
            TrainTrip trip = new TrainTrip().setRouteId(routeId).setTrainName(command.trainName())
                    .setDepartureTime(departure).setArrivalTime(command.arrival().plusDays(day)).setStatus(1);
            trips.insertTrip(trip);
            for (int i = 0; i < command.seatClasses().size(); i++) {
                SaveTripCommand.SeatClass seatClass = command.seatClasses().get(i);
                String name = command.trainName() + " " + command.originCode() + "-" + command.destinationCode() + " - " + seatClass.name();
                trips.insertSeatClass(trip.getId(), name.substring(0, Math.min(NAME_LENGTH, name.length())), seatClass.name(),
                        String.valueOf((char) ('A' + i)), seatClass.seats(), seatClass.priceOriginal(), seatClass.price(), departure);
            }
            first = first == null ? trip.getId() : first;
        }
        log.info("Created {} trip(s) of {} from {}", command.days(), command.trainName(), command.departure());
        return first;
    }

    /** Prices apply to new orders. Times are printed on tickets, so they only change while nobody holds one. */
    private Long update(SaveTripCommand command) {
        TrainTrip trip = openTrip(command.id());
        boolean moved = !trip.getDepartureTime().equals(command.departure()) || !trip.getArrivalTime().equals(command.arrival())
                || !Objects.equals(trip.getTrainName(), command.trainName());
        if (moved) {
            require(command.departure().isAfter(LocalDateTime.now()), "TRIP_IN_THE_PAST");
            require(trips.seatsHeld(trip.getId()) == 0, "TRIP_HAS_TICKETS");
            trips.updateTrip(trip.getId(), command.trainName(), command.departure(), command.arrival());
        }
        for (SaveTripCommand.SeatClass seatClass : command.seatClasses()) {
            require(trips.updatePrice(trip.getId(), seatClass.ticketItemId(), seatClass.priceOriginal(), seatClass.price()), "TRIP_INVALID");
        }
        return trip.getId();
    }

    /** Stops the sale at once; TripCancellationJob then refunds every order. Cannot be undone. */
    @Transactional(rollbackFor = Exception.class)
    public List<TripAdminRow> cancel(Long tripId) {
        openTrip(tripId);
        trips.cancelTrip(tripId);
        log.warn("Trip {} cancelled - {} seat(s) to refund", tripId, trips.seatsHeld(tripId));
        return trips.findTrip(tripId);
    }

    private TrainTrip openTrip(Long tripId) {
        TrainTrip trip = trips.findForUpdate(tripId);
        require(trip != null, "TRIP_NOT_FOUND");
        require(trip.getStatus() == 1, "TRIP_ALREADY_CANCELLED");
        require(trip.getDepartureTime().isAfter(LocalDateTime.now()), "TRIP_IN_THE_PAST");
        return trip;
    }

    private static void require(boolean condition, String code) {
        if (!condition) {
            throw new IllegalArgumentException(code);
        }
    }
}
