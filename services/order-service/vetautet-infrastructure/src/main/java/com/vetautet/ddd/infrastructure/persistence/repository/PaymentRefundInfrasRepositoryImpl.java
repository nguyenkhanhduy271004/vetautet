package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.PaymentRefund;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.PaymentRefundSqlMapper;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public class PaymentRefundInfrasRepositoryImpl implements PaymentRefundRepository {

    private static final Duration RETRY_AFTER = Duration.ofMinutes(2);

    private final PaymentRefundSqlMapper mapper;

    public PaymentRefundInfrasRepositoryImpl(PaymentRefundSqlMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public PaymentRefund open(String refundKey, String txnRef, BigDecimal amount) {
        mapper.insertIfAbsent(refundKey, txnRef, null, amount, false, LocalDateTime.now());
        return mapper.find(refundKey);
    }

    @Override
    public void schedule(String refundKey, String txnRef, String orderNumber, BigDecimal amount) {
        // Rounded down by a second: MySQL rounds fractions up, which would put the first try off for no reason.
        mapper.insertIfAbsent(refundKey, txnRef, orderNumber, amount, true, LocalDateTime.now().minusSeconds(1));
    }

    @Override
    public List<PaymentRefund> claimDue(int limit) {
        LocalDateTime now = LocalDateTime.now();
        return mapper.findDue(now, limit).stream()
                .filter(refund -> mapper.claim(refund.getRefundKey(), now, now.plus(RETRY_AFTER)) > 0)
                .toList();
    }

    @Override
    public BigDecimal sumDone(String txnRef) {
        return mapper.sumDone(txnRef);
    }

    @Override
    public boolean hasOthers(String txnRef, String refundKey) {
        return mapper.countOthers(txnRef, refundKey) > 0;
    }

    @Override
    public void markDone(String refundKey) {
        mapper.markDone(refundKey);
    }

    @Override
    public void markFailed(String refundKey, String reason, boolean uncertain) {
        mapper.markFailed(refundKey, reason, uncertain);
    }
}
