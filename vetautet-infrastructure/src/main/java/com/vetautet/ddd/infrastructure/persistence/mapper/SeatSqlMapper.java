package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.Seat;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface SeatSqlMapper {

    List<Seat> findByTicketItemId(@Param("ticketItemId") Long ticketItemId);

    List<String> findAvailableSeatNumbers(@Param("ticketItemId") Long ticketItemId);

    void insert(Seat seat);
}
