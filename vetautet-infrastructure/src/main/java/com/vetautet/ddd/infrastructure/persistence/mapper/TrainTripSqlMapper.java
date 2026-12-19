package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.PriceCalendarRow;
import com.vetautet.ddd.domain.model.valueobject.TripSearchRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.util.List;

@Mapper
public interface TrainTripSqlMapper {

    TrainTrip findById(@Param("id") Long id);

    void insert(TrainTrip trainTrip);

    // One row per trip x seat-class matching the filters, paginated by distinct trip (not by row) -
    // see TrainTripSqlMapper.xml for how the inner derived table paginates trips before the outer
    // join fans each one back out to all of its seat classes.
    List<TripSearchRow> searchTrips(@Param("originCode") String originCode,
                                     @Param("destinationCode") String destinationCode,
                                     @Param("date") LocalDate date,
                                     @Param("seatClass") String seatClass,
                                     @Param("minPrice") Long minPrice,
                                     @Param("maxPrice") Long maxPrice,
                                     @Param("timeOfDay") String timeOfDay,
                                     @Param("sort") String sort,
                                     @Param("limit") int limit,
                                     @Param("offset") int offset);

    // Same filters as searchTrips, counting distinct trips (not rows) - feeds the "total" field.
    long countSearchTrips(@Param("originCode") String originCode,
                           @Param("destinationCode") String destinationCode,
                           @Param("date") LocalDate date,
                           @Param("seatClass") String seatClass,
                           @Param("minPrice") Long minPrice,
                           @Param("maxPrice") Long maxPrice,
                           @Param("timeOfDay") String timeOfDay);

    // Every seat class of one active trip (same row shape as searchTrips) - backs GetTrip.
    List<TripSearchRow> findTripRows(@Param("tripId") Long tripId);

    // Cheapest seat-class price per day across the whole month, for one origin/destination route.
    List<PriceCalendarRow> priceCalendar(@Param("originCode") String originCode,
                                          @Param("destinationCode") String destinationCode,
                                          @Param("monthStart") LocalDate monthStart,
                                          @Param("monthEnd") LocalDate monthEnd);
}
