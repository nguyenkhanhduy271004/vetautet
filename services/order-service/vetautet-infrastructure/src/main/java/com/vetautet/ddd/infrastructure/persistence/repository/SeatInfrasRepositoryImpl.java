package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.Seat;
import com.vetautet.ddd.domain.repository.SeatRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.SeatSqlMapper;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class SeatInfrasRepositoryImpl implements SeatRepository {

    private final SeatSqlMapper seatSqlMapper;

    public SeatInfrasRepositoryImpl(SeatSqlMapper seatSqlMapper) {
        this.seatSqlMapper = seatSqlMapper;
    }

    @Override
    public List<Seat> findByTicketItemId(Long ticketItemId) {
        return seatSqlMapper.findByTicketItemId(ticketItemId);
    }

    @Override
    public List<String> findAvailableSeatNumbers(Long ticketItemId) {
        return seatSqlMapper.findAvailableSeatNumbers(ticketItemId, seatSqlMapper.findOrderDetailTables());
    }
}
