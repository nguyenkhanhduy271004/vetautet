package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface PaymentAttemptSqlMapper {

    int insert(@Param("a") PaymentAttempt attempt);

    PaymentAttempt findByTxnRef(@Param("txnRef") String txnRef);

    List<PaymentAttempt> findByOrder(@Param("orderNumber") String orderNumber,
                                     @Param("status") PaymentAttemptStatus status);

    List<PaymentAttempt> findIdle(@Param("status") PaymentAttemptStatus status,
                                  @Param("before") LocalDateTime before,
                                  @Param("limit") int limit);

    int updateStatus(@Param("txnRef") String txnRef,
                     @Param("from") List<PaymentAttemptStatus> from,
                     @Param("to") PaymentAttemptStatus to,
                     @Param("providerTxnId") String providerTxnId,
                     @Param("failureCode") String failureCode,
                     @Param("now") LocalDateTime now);

    int touch(@Param("txnRef") String txnRef, @Param("now") LocalDateTime now);
}
