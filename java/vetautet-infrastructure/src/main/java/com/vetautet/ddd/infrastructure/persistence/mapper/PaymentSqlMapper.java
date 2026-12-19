package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface PaymentSqlMapper {

    int insertIfAbsent(@Param("payment") PaymentTransaction payment);

    PaymentTransaction findByOrderNumber(@Param("orderNumber") String orderNumber);

    int markCaptured(@Param("orderNumber") String orderNumber,
                     @Param("gatewayTxnId") String gatewayTxnId);

    int markFailed(@Param("orderNumber") String orderNumber, @Param("reason") String reason);

    int markRefunded(@Param("orderNumber") String orderNumber);
}
