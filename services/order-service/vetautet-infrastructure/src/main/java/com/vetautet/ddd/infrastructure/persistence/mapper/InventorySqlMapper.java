package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface InventorySqlMapper {

    int insertIfAbsent(@Param("reservation") InventoryReservation reservation);

    InventoryReservation findByOrderNumber(@Param("orderNumber") String orderNumber);

    int confirm(@Param("orderNumber") String orderNumber);

    int reduce(@Param("orderNumber") String orderNumber, @Param("quantity") int quantity);

    int release(@Param("orderNumber") String orderNumber);
}
