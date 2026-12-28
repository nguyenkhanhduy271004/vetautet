package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.PaymentRefund;

import java.math.BigDecimal;
import java.util.List;

/** The record of every refund, by a key that names what the money is for: the same key is never paid out twice. */
public interface PaymentRefundRepository {

    /** Records a refund the caller sends itself; returns the existing one when the key is known. */
    PaymentRefund open(String refundKey, String txnRef, BigDecimal amount);

    /** Records a refund for RefundJob, in the transaction that decides it. */
    void schedule(String refundKey, String txnRef, String orderNumber, BigDecimal amount);

    /** Takes the scheduled refunds that are due and puts off their next try, so no other server takes them too. */
    List<PaymentRefund> claimDue(int limit);

    BigDecimal sumDone(String txnRef);

    /** Whether the payment has refunds under other keys, sent or not. */
    boolean hasOthers(String txnRef, String refundKey);

    void markDone(String refundKey);

    /** @param uncertain no answer came back, so the money may be on its way */
    void markFailed(String refundKey, String reason, boolean uncertain);
}
