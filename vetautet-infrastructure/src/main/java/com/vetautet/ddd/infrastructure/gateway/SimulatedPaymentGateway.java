package com.vetautet.ddd.infrastructure.gateway;

import com.vetautet.ddd.domain.gateway.PaymentGateway;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Stand-in payment provider so the saga can be exercised without a real PSP. To use a real one,
 * add its {@link PaymentGateway} bean and set {@code vetautet.payment.gateway} to something other
 * than {@code simulated}.
 *
 * <p>It models the two properties the saga depends on: charges are idempotent on the key, and a
 * configurable share of attempts fail so the compensation path actually gets exercised.
 */
@Component
@ConditionalOnProperty(name = "vetautet.payment.gateway", havingValue = "simulated", matchIfMissing = true)
@Slf4j
public class SimulatedPaymentGateway implements PaymentGateway {

    private final Map<String, String> chargesByIdempotencyKey = new ConcurrentHashMap<>();

    private final double failureRate;

    public SimulatedPaymentGateway(@Value("${vetautet.payment.simulated-failure-rate:0.0}") double failureRate) {
        this.failureRate = failureRate;
        log.info("Simulated payment gateway active - failure rate {}", failureRate);
    }

    @Override
    public ChargeResult charge(String idempotencyKey, Long userId, BigDecimal amount, String method) {
        String existingTxnId = chargesByIdempotencyKey.get(idempotencyKey);
        if (existingTxnId != null) {
            log.info("Replaying charge for idempotency key {} - returning txn {}", idempotencyKey, existingTxnId);
            return ChargeResult.ok(existingTxnId);
        }

        if (failureRate > 0 && Math.random() < failureRate) {
            log.warn("Simulated payment decline for key {} (user {}, amount {})",
                    idempotencyKey, userId, amount);
            return ChargeResult.failed("SIMULATED_DECLINE");
        }

        String gatewayTxnId = "SIM-" + idempotencyKey;
        // putIfAbsent: two threads charging the same key must agree on one transaction id.
        String raced = chargesByIdempotencyKey.putIfAbsent(idempotencyKey, gatewayTxnId);
        log.info("Simulated charge of {} via {} for user {} - txn {}", amount, method, userId, gatewayTxnId);
        return ChargeResult.ok(raced != null ? raced : gatewayTxnId);
    }

    @Override
    public RefundResult refund(String gatewayTxnId, BigDecimal amount) {
        log.info("Simulated refund of {} for txn {}", amount, gatewayTxnId);
        return RefundResult.ok();
    }
}
