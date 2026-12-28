package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.DepartingOrder;
import com.vetautet.ddd.domain.model.valueobject.TripAdminRow;
import com.vetautet.ddd.domain.repository.TripAdminRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TrainTripSqlMapper;
import com.vetautet.ddd.infrastructure.persistence.mapper.TripAdminSqlMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.IntStream;

@Repository
public class TripAdminInfrasRepositoryImpl implements TripAdminRepository {

    private final TripAdminSqlMapper mapper;
    private final TrainTripSqlMapper tripMapper;

    public TripAdminInfrasRepositoryImpl(TripAdminSqlMapper mapper, TrainTripSqlMapper tripMapper) {
        this.mapper = mapper;
        this.tripMapper = tripMapper;
    }

    @Override
    public List<TripAdminRow> findTrips(LocalDateTime from, LocalDateTime to, String originCode, String destinationCode, int limit) {
        return mapper.findTrips(from, to, originCode, destinationCode, limit);
    }

    @Override
    public List<TripAdminRow> findTrip(Long tripId) {
        return mapper.findTrip(tripId);
    }

    @Override
    public Long routeBetween(String originCode, String destinationCode) {
        Long route = mapper.findRoute(originCode, destinationCode);
        if (route == null) {
            mapper.insertRouteIfAbsent(originCode, destinationCode);
            route = mapper.findRoute(originCode, destinationCode);
        }
        return route;
    }

    @Override
    public boolean tripExists(Long routeId, String trainName, LocalDateTime departure) {
        return mapper.countTrips(routeId, trainName, departure) > 0;
    }

    @Override
    public void insertTrip(TrainTrip trip) {
        tripMapper.insert(trip);
    }

    @Override
    public void insertSeatClass(Long tripId, String name, String seatClass, String seatPrefix, int seats,
                                long priceOriginal, long price, LocalDateTime saleEnds) {
        TicketDetail item = new TicketDetail()
                .setTripId(tripId).setName(name).setDescription(name).setSeatClass(seatClass)
                .setStockInitial(seats).setPriceOriginal(priceOriginal).setPriceFlash(price);
        mapper.insertSeatClass(item, saleEnds);
        mapper.insertSeats(item.getId(), IntStream.rangeClosed(1, seats).mapToObj(n -> seatPrefix + n).toList());
    }

    @Override
    public TrainTrip findForUpdate(Long tripId) {
        return mapper.findForUpdate(tripId);
    }

    @Override
    public void updateTrip(Long tripId, String trainName, LocalDateTime departure, LocalDateTime arrival) {
        mapper.updateTrip(tripId, trainName, departure, arrival);
        mapper.updateSaleEnd(tripId, departure);
    }

    @Override
    public boolean updatePrice(Long tripId, Long ticketItemId, long priceOriginal, long price) {
        return mapper.updatePrice(tripId, ticketItemId, priceOriginal, price) > 0;
    }

    @Override
    public void cancelTrip(Long tripId) {
        mapper.cancelTrip(tripId);
    }

    @Override
    public int seatsHeld(Long tripId) {
        return mapper.seatsHeld(tripId);
    }

    @Override
    public List<String> findOrdersOnCancelledTrips(int limit) {
        return mapper.findOrdersOnCancelledTrips(limit);
    }

    @Override
    public List<DepartingOrder> findOrdersToRemind(LocalDateTime from, LocalDateTime to, int limit) {
        return mapper.findOrdersToRemind(from, to, limit);
    }

    @Override
    public boolean markReminded(String orderNumber) {
        return mapper.markReminded(orderNumber) > 0;
    }
}
