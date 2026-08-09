package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** MyBatis mapper for {@code inventory_reservation} - a single table, not partitioned. */
@Mapper
public interface InventorySqlMapper {

    /** {@code INSERT IGNORE} - relies on UNIQUE(order_number) and returns 0 when it already exists. */
    int insertIfAbsent(@Param("reservation") InventoryReservation reservation);

    InventoryReservation findByOrderNumber(@Param("orderNumber") String orderNumber);

    int confirm(@Param("orderNumber") String orderNumber);

    int release(@Param("orderNumber") String orderNumber);
}
