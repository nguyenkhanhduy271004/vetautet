package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;

import java.time.LocalDateTime;
import java.util.List;

/** Every mark* is guarded by the current status, so an IPN, a redirect and the job can race safely. */
public interface PaymentAttemptRepository {

    void insert(PaymentAttempt attempt);

    PaymentAttempt findByTxnRef(String txnRef);

    /** The attempt that paid for the order, or null. */
    PaymentAttempt findPaid(String orderNumber);

    List<PaymentAttempt> findPending(String orderNumber);

    /** Attempts in a status that nobody touched since {@code before}, oldest first. */
    List<PaymentAttempt> findIdle(PaymentAttemptStatus status, LocalDateTime before, int limit);

    /** Also from FAILED: some banks report a failure first and the money afterwards. */
    boolean markPaid(String txnRef, String providerTxnId);

    boolean markFailed(String txnRef, String failureCode);

    boolean markRefundDue(String txnRef);

    boolean markRefunded(String txnRef);

    void touch(String txnRef);
}
