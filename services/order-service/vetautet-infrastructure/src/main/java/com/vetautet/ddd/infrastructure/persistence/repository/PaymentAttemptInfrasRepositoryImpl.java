package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.PaymentAttemptSqlMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

import static com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus.FAILED;
import static com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus.PAID;
import static com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus.PENDING;
import static com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus.REFUNDED;
import static com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus.REFUND_DUE;

@Repository
public class PaymentAttemptInfrasRepositoryImpl implements PaymentAttemptRepository {

    private final PaymentAttemptSqlMapper mapper;

    public PaymentAttemptInfrasRepositoryImpl(PaymentAttemptSqlMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public void insert(PaymentAttempt attempt) {
        mapper.insert(attempt);
    }

    @Override
    public PaymentAttempt findByTxnRef(String txnRef) {
        return mapper.findByTxnRef(txnRef);
    }

    @Override
    public PaymentAttempt findPaid(String orderNumber) {
        List<PaymentAttempt> paid = mapper.findByOrder(orderNumber, PAID);
        return paid.isEmpty() ? null : paid.get(0);
    }

    @Override
    public List<PaymentAttempt> findPending(String orderNumber) {
        return mapper.findByOrder(orderNumber, PENDING);
    }

    @Override
    public List<PaymentAttempt> findIdle(PaymentAttemptStatus status, LocalDateTime before, int limit) {
        return mapper.findIdle(status, before, limit);
    }

    @Override
    public boolean markPaid(String txnRef, String providerTxnId) {
        return update(txnRef, List.of(PENDING, FAILED), PAID, providerTxnId, null);
    }

    @Override
    public boolean markFailed(String txnRef, String failureCode) {
        return update(txnRef, List.of(PENDING), FAILED, null, failureCode);
    }

    @Override
    public boolean markRefundDue(String txnRef) {
        return update(txnRef, List.of(PAID), REFUND_DUE, null, null);
    }

    @Override
    public boolean markRefunded(String txnRef) {
        return update(txnRef, List.of(PAID, REFUND_DUE), REFUNDED, null, null);
    }

    @Override
    public void touch(String txnRef) {
        mapper.touch(txnRef, LocalDateTime.now());
    }

    private boolean update(String txnRef, List<PaymentAttemptStatus> from, PaymentAttemptStatus to,
                           String providerTxnId, String failureCode) {
        return mapper.updateStatus(txnRef, from, to, providerTxnId, failureCode, LocalDateTime.now()) > 0;
    }
}
