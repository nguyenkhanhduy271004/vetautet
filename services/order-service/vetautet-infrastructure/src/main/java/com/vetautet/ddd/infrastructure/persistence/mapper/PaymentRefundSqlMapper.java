package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.PaymentRefund;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface PaymentRefundSqlMapper {

    String COLUMNS = "refund_key AS refundKey, txn_ref AS txnRef, order_number AS orderNumber, amount, done, uncertain";

    @Insert("INSERT IGNORE INTO payment_refund (refund_key, txn_ref, order_number, amount, by_job, next_try_at) "
            + "VALUES (#{key}, #{txnRef}, #{orderNumber}, #{amount}, #{byJob}, #{nextTryAt})")
    int insertIfAbsent(@Param("key") String key, @Param("txnRef") String txnRef, @Param("orderNumber") String orderNumber,
                       @Param("amount") BigDecimal amount, @Param("byJob") boolean byJob, @Param("nextTryAt") LocalDateTime nextTryAt);

    @Select("SELECT " + COLUMNS + " FROM payment_refund WHERE refund_key = #{key}")
    PaymentRefund find(@Param("key") String key);

    @Select("SELECT " + COLUMNS + " FROM payment_refund WHERE done = 0 AND by_job = 1 AND next_try_at <= #{now} "
            + "ORDER BY next_try_at LIMIT #{limit}")
    List<PaymentRefund> findDue(@Param("now") LocalDateTime now, @Param("limit") int limit);

    /** Only one of several servers gets a row. */
    @Update("UPDATE payment_refund SET next_try_at = #{nextTryAt} WHERE refund_key = #{key} AND done = 0 AND next_try_at <= #{now}")
    int claim(@Param("key") String key, @Param("now") LocalDateTime now, @Param("nextTryAt") LocalDateTime nextTryAt);

    @Select("SELECT COALESCE(SUM(amount), 0) FROM payment_refund WHERE txn_ref = #{txnRef} AND done = 1")
    BigDecimal sumDone(@Param("txnRef") String txnRef);

    @Select("SELECT COUNT(*) FROM payment_refund WHERE txn_ref = #{txnRef} AND refund_key <> #{key}")
    int countOthers(@Param("txnRef") String txnRef, @Param("key") String key);

    @Update("UPDATE payment_refund SET done = 1, failure = NULL WHERE refund_key = #{key}")
    int markDone(@Param("key") String key);

    @Update("UPDATE payment_refund SET failure = LEFT(#{reason}, 255), uncertain = uncertain OR #{uncertain} WHERE refund_key = #{key}")
    int markFailed(@Param("key") String key, @Param("reason") String reason, @Param("uncertain") boolean uncertain);
}
