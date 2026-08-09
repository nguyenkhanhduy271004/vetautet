package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.gateway.PaymentGateway;
import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.model.enums.PaymentStatus;
import com.vetautet.ddd.domain.repository.PaymentRepository;
import com.vetautet.ddd.domain.service.PaymentDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
@Slf4j
public class PaymentDomainServiceImpl implements PaymentDomainService {

    private final PaymentRepository paymentRepository;
    private final PaymentGateway paymentGateway;

    public PaymentDomainServiceImpl(PaymentRepository paymentRepository, PaymentGateway paymentGateway) {
        this.paymentRepository = paymentRepository;
        this.paymentGateway = paymentGateway;
    }

    /**
     * Deliberately not {@code @Transactional}: the gateway call in the middle can take seconds,
     * and holding a HikariCP connection for that long would exhaust the pool at peak. Split into
     * three short beats instead - write PENDING, call the gateway, write the outcome. The PENDING
     * row is what lets the reconciliation job find hung transactions.
     */
    @Override
    public PaymentTransaction charge(String orderNumber, Long userId, BigDecimal amount, String paymentMethod) {
        log.debug("Charging order {} - user {}, amount {}, method {}",
                orderNumber, userId, amount, paymentMethod);

        PaymentTransaction existing = paymentRepository.findByOrderNumber(orderNumber);
        if (existing != null && existing.statusEnum() != PaymentStatus.PENDING) {
            log.info("Order {} already has a {} transaction - not charging again",
                    orderNumber, existing.statusEnum());
            return existing;
        }

        if (existing == null) {
            PaymentTransaction pending = new PaymentTransaction()
                    .setOrderNumber(orderNumber)
                    .setUserId(userId)
                    .setAmount(amount)
                    .setPaymentMethod(paymentMethod)
                    .withStatus(PaymentStatus.PENDING);

            if (paymentRepository.insertIfAbsent(pending) == 0) {
                // UNIQUE(order_number) stopped a concurrent consumer - read back its outcome.
                existing = paymentRepository.findByOrderNumber(orderNumber);
                if (existing != null && existing.statusEnum() != PaymentStatus.PENDING) {
                    log.info("Concurrent consumer already settled order {} as {}",
                            orderNumber, existing.statusEnum());
                    return existing;
                }
            }
        }

        // Idempotency key = order number, so retries never charge the customer twice.
        PaymentGateway.ChargeResult result = paymentGateway.charge(orderNumber, userId, amount, paymentMethod);

        if (result.success()) {
            paymentRepository.markCaptured(orderNumber, result.gatewayTxnId());
            log.info("Charged order {} successfully - gateway txn {}", orderNumber, result.gatewayTxnId());
        } else {
            paymentRepository.markFailed(orderNumber, result.failureReason());
            log.warn("Charge failed for order {} - reason: {}", orderNumber, result.failureReason());
        }
        return paymentRepository.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean refund(String orderNumber) {
        PaymentTransaction payment = paymentRepository.findByOrderNumber(orderNumber);

        if (payment == null) {
            log.info("Order {} never had a transaction - nothing to refund", orderNumber);
            return true;
        }
        if (payment.statusEnum() == PaymentStatus.REFUNDED) {
            log.info("Order {} already refunded - skipping", orderNumber);
            return true;
        }
        if (payment.statusEnum() != PaymentStatus.CAPTURED) {
            // PENDING or FAILED: the money never left the customer.
            log.info("Order {} is {} - no refund needed", orderNumber, payment.statusEnum());
            return true;
        }

        PaymentGateway.RefundResult result = paymentGateway.refund(payment.getGatewayTxnId(), payment.getAmount());
        if (!result.success()) {
            log.error("Refund failed for order {} (txn {}) - reason: {}",
                    orderNumber, payment.getGatewayTxnId(), result.failureReason());
            return false;
        }

        paymentRepository.markRefunded(orderNumber);
        log.info("Refunded order {} - amount {}", orderNumber, payment.getAmount());
        return true;
    }

    @Override
    public PaymentTransaction findByOrderNumber(String orderNumber) {
        return paymentRepository.findByOrderNumber(orderNumber);
    }
}
