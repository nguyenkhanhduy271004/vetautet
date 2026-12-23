package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.PriceCalendarRow;
import com.vetautet.ddd.domain.model.valueobject.TripSearchRow;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface TrainTripRepository {

    Optional<TrainTrip> findById(Long id);

    /** One row per trip x seat class, paginated by distinct trip. */
    List<TripSearchRow> searchTrips(String originCode, String destinationCode, LocalDate date, String seatClass,
                                    Long minPrice, Long maxPrice, String timeOfDay, String sort, int limit, int offset);

    /** Number of distinct trips matching the same filters as {@link #searchTrips}. */
    long countSearchTrips(String originCode, String destinationCode, LocalDate date, String seatClass,
                          Long minPrice, Long maxPrice, String timeOfDay);

    /** Every seat class of one active trip; empty if the trip does not exist or is not on sale. */
    List<TripSearchRow> findTripRows(Long tripId);

    /** Cheapest price per day of the given range, for one origin/destination pair. */
    List<PriceCalendarRow> priceCalendar(String originCode, String destinationCode, LocalDate from, LocalDate to);
}
