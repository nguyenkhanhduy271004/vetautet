package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.DepartingOrder;
import com.vetautet.ddd.domain.model.valueobject.TripAdminRow;

import java.time.LocalDateTime;
import java.util.List;

/** Trips as the back office sees them, and the orders that depend on a trip. */
public interface TripAdminRepository {

    /** Trips leaving in [from, to), soonest first, one row per seat class. Null station codes match every station. */
    List<TripAdminRow> findTrips(LocalDateTime from, LocalDateTime to, String originCode, String destinationCode, int limit);

    List<TripAdminRow> findTrip(Long tripId);

    /** The route between two stations, created when it is new; null when a station does not exist. */
    Long routeBetween(String originCode, String destinationCode);

    boolean tripExists(Long routeId, String trainName, LocalDateTime departure);

    void insertTrip(TrainTrip trip);

    /** Adds a class with its seats, numbered {@code seatPrefix}1, 2, 3... */
    void insertSeatClass(Long tripId, String name, String seatClass, String seatPrefix, int seats,
                         long priceOriginal, long price, LocalDateTime saleEnds);

    /** Locks the trip, so its status cannot change until the transaction ends. */
    TrainTrip findForUpdate(Long tripId);

    void updateTrip(Long tripId, String trainName, LocalDateTime departure, LocalDateTime arrival);

    boolean updatePrice(Long tripId, Long ticketItemId, long priceOriginal, long price);

    void cancelTrip(Long tripId);

    int seatsHeld(Long tripId);

    /** Orders that still hold seats on a cancelled trip. */
    List<String> findOrdersOnCancelledTrips(int limit);

    /** Orders with seats on a train leaving in (from, to] that nobody was reminded of yet. */
    List<DepartingOrder> findOrdersToRemind(LocalDateTime from, LocalDateTime to, int limit);

    /** @return false when another server was faster */
    boolean markReminded(String orderNumber);
}
