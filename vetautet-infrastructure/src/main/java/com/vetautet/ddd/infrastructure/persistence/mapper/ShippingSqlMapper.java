package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ShippingSqlMapper {

    int insertIfAbsent(@Param("shipping") ShippingOrder shipping);

    ShippingOrder findByOrderNumber(@Param("orderNumber") String orderNumber);

    int markIssued(@Param("orderNumber") String orderNumber,
                   @Param("trackingCode") String trackingCode);

    int markCancelled(@Param("orderNumber") String orderNumber, @Param("reason") String reason);
}
