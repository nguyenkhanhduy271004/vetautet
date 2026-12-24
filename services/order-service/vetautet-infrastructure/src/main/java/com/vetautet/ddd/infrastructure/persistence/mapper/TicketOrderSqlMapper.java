package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.entity.TicketOrderItem;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

// ${table} is interpolated; safe only because the value always comes from PartitionKey#table(String).
@Mapper
public interface TicketOrderSqlMapper {

    int insert(@Param("table") String table, @Param("order") TicketOrder order);

    int insertItems(@Param("table") String table, @Param("items") List<TicketOrderItem> items);

    TicketOrder findByOrderNumber(@Param("table") String table,
                                  @Param("orderNumber") String orderNumber);

    TicketOrder findByIdempotencyKey(@Param("table") String table,
                                     @Param("userId") Long userId,
                                     @Param("idempotencyKey") String idempotencyKey);

    List<TicketOrderItem> findItems(@Param("table") String table,
                                    @Param("orderNumber") String orderNumber);

    List<TicketOrder> findByUserId(@Param("table") String table,
                                   @Param("userId") Long userId,
                                   @Param("limit") int limit,
                                   @Param("offset") int offset);

    List<TicketOrder> findByStatusPlacedBefore(@Param("table") String table,
                                               @Param("status") int status,
                                               @Param("placedBefore") LocalDateTime placedBefore,
                                               @Param("limit") int limit);

    int compareAndSetStatus(@Param("table") String table,
                            @Param("orderNumber") String orderNumber,
                            @Param("expectedStatus") int expectedStatus,
                            @Param("nextStatus") int nextStatus);

    int releaseSeats(@Param("table") String table, @Param("orderNumber") String orderNumber);

    int updateStatus(@Param("table") String table,
                     @Param("orderNumber") String orderNumber,
                     @Param("nextStatus") int nextStatus);
}
