package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.PriceCalendarRow;
import com.vetautet.ddd.domain.model.valueobject.TripSearchRow;
import com.vetautet.ddd.domain.repository.TrainTripRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TrainTripSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@Slf4j
public class TrainTripInfrasRepositoryImpl implements TrainTripRepository {

    @Autowired
    private TrainTripSqlMapper trainTripSqlMapper;

    @Override
    public Optional<TrainTrip> findById(Long id) {
        return Optional.ofNullable(trainTripSqlMapper.findById(id));
    }

    @Override
    public List<TripSearchRow> searchTrips(String originCode, String destinationCode, LocalDate date, String seatClass,
                                           Long minPrice, Long maxPrice, String timeOfDay, String sort, int limit, int offset) {
        return trainTripSqlMapper.searchTrips(originCode, destinationCode, date, seatClass,
                minPrice, maxPrice, timeOfDay, sort, limit, offset, LocalDateTime.now());
    }

    @Override
    public long countSearchTrips(String originCode, String destinationCode, LocalDate date, String seatClass,
                                 Long minPrice, Long maxPrice, String timeOfDay) {
        return trainTripSqlMapper.countSearchTrips(originCode, destinationCode, date, seatClass, minPrice, maxPrice, timeOfDay,
                LocalDateTime.now());
    }

    @Override
    public List<TripSearchRow> findTripRows(Long tripId) {
        return trainTripSqlMapper.findTripRows(tripId, LocalDateTime.now());
    }

    @Override
    public List<PriceCalendarRow> priceCalendar(String originCode, String destinationCode, LocalDate from, LocalDate to) {
        return trainTripSqlMapper.priceCalendar(originCode, destinationCode, from, to, LocalDateTime.now());
    }
}
