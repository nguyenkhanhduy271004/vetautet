package com.vetautet.ddd.infrastructure.gateway;

import com.vetautet.ddd.domain.model.entity.PaymentRefund;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;

import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.gateway.PaymentGateway;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

/**
 * What the saga's PAYMENT step talks to. Online methods were already paid on the provider's page before the
 * saga started, so "charging" only looks that payment up; the other methods are simulated.
 */
@Component
@Primary
@Slf4j
public class RoutingPaymentGateway implements PaymentGateway {

    private final PaymentAttemptRepository attempts;
    private final PaymentRefundRepository refunds;
    private final List<OnlinePaymentProvider> providers;
    private final SimulatedPaymentGateway simulated;

    public RoutingPaymentGateway(PaymentAttemptRepository attempts, PaymentRefundRepository refunds, List<OnlinePaymentProvider> providers,
                                 SimulatedPaymentGateway simulated) {
        this.attempts = attempts;
        this.refunds = refunds;
        this.providers = providers;
        this.simulated = simulated;
        providers.forEach(p -> log.info("Payment provider {} {} - methods {}",
                p.name(), p.isEnabled() ? "active" : "has no keys, simulated instead", p.methods()));
    }

    @Override
    public ChargeResult charge(String orderNumber, Long userId, BigDecimal amount, String method) {
        PaymentAttempt paid = attempts.findPaid(orderNumber);
        if (paid != null) {
            return ChargeResult.ok(paid.getTxnRef());
        }
        if (providers.stream().anyMatch(p -> p.isEnabled() && p.methods().contains(method))) {
            return ChargeResult.failed("NO_TRANSACTION");
        }
        return simulated.charge(orderNumber, userId, amount, method);
    }

    @Override
    public RefundResult refund(String txnRef, BigDecimal amount, String refundKey) {
        PaymentAttempt attempt = attempts.findByTxnRef(txnRef);
        if (attempt == null) {
            return simulated.refund(txnRef, amount, refundKey);
        }
        if (attempt.getStatus() == PaymentAttemptStatus.REFUNDED) {
            return RefundResult.ok();
        }
        PaymentRefund refund = refunds.open(refundKey, txnRef, amount);
        if (refund.isDone()) {
            return RefundResult.ok();
        }
        BigDecimal returned = refunds.sumDone(txnRef);
        boolean maybeSent = refund.isUncertain() || !refunds.hasOthers(txnRef, refundKey);
        OnlinePaymentProvider provider = providers.stream()
                .filter(p -> p.name().equals(attempt.getProvider())).findFirst().orElseThrow();
        RefundResult result;
        try {
            result = provider.refund(attempt, amount, returned, maybeSent);
        } catch (RuntimeException e) {
            log.error("Refund of {} could not be sent", txnRef, e);
            refunds.markFailed(refundKey, e.getMessage(), true);
            return RefundResult.failed(e.getMessage());
        }
        if (!result.success()) {
            refunds.markFailed(refundKey, result.failureReason(), false);
            return result;
        }
        refunds.markDone(refundKey);
        if (returned.add(amount).compareTo(attempt.getAmount()) >= 0) {
            attempts.markRefunded(txnRef);
        }
        return result;
    }
}
