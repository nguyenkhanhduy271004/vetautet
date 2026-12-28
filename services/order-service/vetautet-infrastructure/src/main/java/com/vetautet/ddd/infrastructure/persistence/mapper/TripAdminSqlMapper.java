package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.DepartingOrder;
import com.vetautet.ddd.domain.model.valueobject.TripAdminRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface TripAdminSqlMapper {

    List<TripAdminRow> findTrips(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                                 @Param("originCode") String originCode, @Param("destinationCode") String destinationCode,
                                 @Param("limit") int limit);

    List<TripAdminRow> findTrip(@Param("tripId") Long tripId);

    int insertRouteIfAbsent(@Param("originCode") String originCode, @Param("destinationCode") String destinationCode);

    Long findRoute(@Param("originCode") String originCode, @Param("destinationCode") String destinationCode);

    int countTrips(@Param("routeId") Long routeId, @Param("trainName") String trainName, @Param("departure") LocalDateTime departure);

    int insertSeatClass(@Param("item") TicketDetail item, @Param("saleEnds") LocalDateTime saleEnds);

    int insertSeats(@Param("ticketItemId") Long ticketItemId, @Param("seatNumbers") List<String> seatNumbers);

    TrainTrip findForUpdate(@Param("tripId") Long tripId);

    int updateTrip(@Param("tripId") Long tripId, @Param("trainName") String trainName,
                   @Param("departure") LocalDateTime departure, @Param("arrival") LocalDateTime arrival);

    int updateSaleEnd(@Param("tripId") Long tripId, @Param("saleEnds") LocalDateTime saleEnds);

    int updatePrice(@Param("tripId") Long tripId, @Param("ticketItemId") Long ticketItemId,
                    @Param("priceOriginal") long priceOriginal, @Param("price") long price);

    int cancelTrip(@Param("tripId") Long tripId);

    int seatsHeld(@Param("tripId") Long tripId);

    List<String> findOrdersOnCancelledTrips(@Param("limit") int limit);

    List<DepartingOrder> findOrdersToRemind(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to, @Param("limit") int limit);

    int markReminded(@Param("orderNumber") String orderNumber);
}
