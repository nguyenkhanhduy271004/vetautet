package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface TicketDetailSqlMapper {

    TicketDetail findById(@Param("id") Long id);

    Integer getStockAvailable(@Param("ticketId") Long ticketId);

    int decreaseStockLevel1(@Param("ticketId") Long ticketId, @Param("quantity") int quantity);

    int decreaseStockLevel2(@Param("ticketId") Long ticketId, @Param("quantity") int quantity);

    int decreaseStockLevel3Cas(@Param("ticketId") Long ticketId,
                               @Param("quantity") int quantity,
                               @Param("oldStockAvailable") int oldStockAvailable);

    int increaseStock(@Param("ticketId") Long ticketId, @Param("quantity") int quantity);

    List<TicketDetail> findSellableItems();

    List<TicketDetail> findByTripId(@Param("tripId") Long tripId);
}
