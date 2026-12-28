package com.vetautet.ddd.application.service.payment;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.application.service.order.OrderContextStore;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter.PaidAttemptOutcome;
import com.vetautet.ddd.application.service.payment.PaymentCallbackResult.Code;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.CheckoutInfo;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentReport;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentState;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderNotCalledException;
import com.vetautet.ddd.domain.gateway.PaymentGateway;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Payments made on a provider's page. The order stays CREATED (seats held) while the customer is there; only a
 * confirmed payment starts the saga. The confirmation arrives as an IPN, as the signed return redirect, or from
 * the provider's query API, in any order and more than once.
 */
@Service
@Slf4j
public class OnlinePaymentService {

    /** Leaves the IPN and the redirect time to arrive before asking the provider. */
    private static final Duration IDLE = Duration.ofMinutes(1);
    /** How long after its deadline an unfinished attempt is still checked for late money: MoMo pages live 100 minutes. */
    private static final Duration LATE_PAYMENT_WINDOW = Duration.ofHours(2);
    /** While the provider gives no answer the money may still be there, so the attempt is kept open longer. */
    private static final Duration NO_ANSWER_WINDOW = Duration.ofDays(1);
    private static final int BATCH = 50;

    private final List<OnlinePaymentProvider> providers;
    private final PaymentAttemptRepository attempts;
    private final OrderDomainService orderDomainService;
    private final OrderTransactionalWriter orderTransactionalWriter;
    private final OrderContextStore contextStore;
    private final PaymentGateway paymentGateway;

    public OnlinePaymentService(List<OnlinePaymentProvider> providers,
                                PaymentAttemptRepository attempts,
                                OrderDomainService orderDomainService,
                                OrderTransactionalWriter orderTransactionalWriter,
                                OrderContextStore contextStore,
                                PaymentGateway paymentGateway) {
        this.providers = providers;
        this.attempts = attempts;
        this.orderDomainService = orderDomainService;
        this.orderTransactionalWriter = orderTransactionalWriter;
        this.contextStore = contextStore;
        this.paymentGateway = paymentGateway;
    }

    public boolean handles(String paymentMethod) {
        return providerFor(paymentMethod).isPresent();
    }

    /** Returns the URL of the payment page.
     *
     * @param paired the other half of a round trip, paid with the same payment; null = none
     */
    public String start(TicketOrder order, TicketOrder paired, String paymentMethod, LocalDateTime deadline, CheckoutInfo info, String returnUrl) {
        OnlinePaymentProvider provider = providerFor(paymentMethod).orElseThrow();
        PaymentAttempt attempt = new PaymentAttempt()
                .setTxnRef(newTxnRef(order.getOrderNumber()))
                .setOrderNumber(order.getOrderNumber())
                .setUserId(order.getUserId())
                .setProvider(provider.name())
                .setPaymentMethod(paymentMethod)
                .setAmount(paired == null ? order.getTotalAmount() : order.getTotalAmount().add(paired.getTotalAmount()))
                .setPairedOrder(paired == null ? null : paired.getOrderNumber())
                .setStatus(PaymentAttemptStatus.PENDING)
                .setReturnUrl(returnUrl)
                .setCreatedAt(LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS))
                .setExpiresAt(deadline.truncatedTo(ChronoUnit.SECONDS));
        // Stored first: an IPN must never arrive for an attempt we do not know.
        attempts.insert(attempt);
        try {
            String url = provider.createPaymentUrl(attempt, info);
            log.info("Order {} sent to {} - txnRef {}", order.getOrderNumber(), provider.name(), attempt.getTxnRef());
            return url;
        } catch (RuntimeException e) {
            attempts.markFailed(attempt.getTxnRef(), "CREATE_FAILED");
            throw e;
        }
    }

    public PaymentCallbackResult handleCallback(String providerName, Map<String, String> params) {
        Optional<PaymentReport> report = byName(providerName).readCallback(params);
        if (report.isEmpty()) {
            log.warn("Rejected a {} callback with a wrong signature", providerName);
            return PaymentCallbackResult.of(Code.INVALID_SIGNATURE);
        }
        PaymentAttempt attempt = attempts.findByTxnRef(report.get().txnRef());
        if (attempt == null || !attempt.getProvider().equals(providerName)) {
            return PaymentCallbackResult.of(Code.NOT_FOUND);
        }
        Code code = apply(attempt, report.get());
        return new PaymentCallbackResult(code, attempt.getOrderNumber(),
                report.get().state() == PaymentState.PAID && code != Code.INVALID_AMOUNT, attempt.getReturnUrl());
    }

    /** Last look before an order expires: did the customer pay without us hearing about it? */
    public boolean wasPaidMeanwhile(String orderNumber) {
        boolean paid = false;
        for (PaymentAttempt attempt : attempts.findPending(orderNumber)) {
            paid |= checkWithProvider(attempt) == Check.PAID;
        }
        return paid;
    }

    /** Covers lost IPNs and customers who close the browser before returning. */
    public void reconcilePending() {
        LocalDateTime now = LocalDateTime.now();
        for (PaymentAttempt attempt : attempts.findIdle(PaymentAttemptStatus.PENDING, now.minus(IDLE), BATCH)) {
            attempts.touch(attempt.getTxnRef());
            Check check = checkWithProvider(attempt);
            if (check == Check.NOT_ASKED) {
                continue; // however old, it is only given up after the provider was really asked
            }
            boolean answered = check != Check.NO_ANSWER;
            if (answered && now.isAfter(attempt.getExpiresAt().plus(LATE_PAYMENT_WINDOW))) {
                attempts.markFailed(attempt.getTxnRef(), "NOT_PAID");
            } else if (!answered && now.isAfter(attempt.getExpiresAt().plus(NO_ANSWER_WINDOW))) {
                log.error("Giving up on {} - {} never said whether it was paid, check it by hand",
                        attempt.getTxnRef(), attempt.getProvider());
                attempts.markFailed(attempt.getTxnRef(), "NO_ANSWER");
            }
        }
    }

    public void refundDue() {
        for (PaymentAttempt attempt : attempts.findIdle(PaymentAttemptStatus.REFUND_DUE, LocalDateTime.now().minus(IDLE), BATCH)) {
            // Touched first, so another instance does not pick it up while the refund is running.
            attempts.touch(attempt.getTxnRef());
            PaymentGateway.RefundResult result = paymentGateway.refund(attempt.getTxnRef(), attempt.getAmount(), "UNUSED-" + attempt.getTxnRef());
            if (result.success()) {
                log.info("Returned {} VND of {} - order {} could not use it", attempt.getAmount(),
                        attempt.getTxnRef(), attempt.getOrderNumber());
            } else {
                log.error("Refund of {} failed, will retry - {}", attempt.getTxnRef(), result.failureReason());
            }
        }
    }

    private enum Check { PAID, NOT_PAID, NO_ANSWER, NOT_ASKED }

    private Check checkWithProvider(PaymentAttempt attempt) {
        try {
            PaymentReport report = byName(attempt.getProvider()).query(attempt);
            apply(attempt, report);
            return report.state() == PaymentState.PAID ? Check.PAID : Check.NOT_PAID;
        } catch (ProviderNotCalledException e) {
            log.info("Did not check {} - {}", attempt.getTxnRef(), e.getMessage());
            return Check.NOT_ASKED;
        } catch (RuntimeException e) {
            log.warn("Could not check {} with {} - {}", attempt.getTxnRef(), attempt.getProvider(), e.getMessage());
            return Check.NO_ANSWER;
        }
    }

    private Code apply(PaymentAttempt attempt, PaymentReport report) {
        if (report.state() == PaymentState.PENDING) {
            return Code.RECORDED;
        }
        if (report.state() == PaymentState.FAILED) {
            boolean recorded = attempts.markFailed(attempt.getTxnRef(), report.code());
            return recorded ? Code.RECORDED : Code.ALREADY_RECORDED;
        }
        if (report.amount() != attempt.amountInVnd()) {
            log.error("Payment {} is {} VND, expected {} - not accepted", attempt.getTxnRef(), report.amount(), attempt.getAmount());
            return Code.INVALID_AMOUNT;
        }
        return applyPaid(attempt, report.providerTxnId());
    }

    private Code applyPaid(PaymentAttempt attempt, String providerTxnId) {
        String orderNumber = attempt.getOrderNumber();
        String paired = attempt.getPairedOrder();
        PaidAttemptOutcome outcome = orderTransactionalWriter.recordPaidAttempt(attempt, providerTxnId,
                contextOf(orderNumber, attempt), paired == null ? null : contextOf(paired, attempt));
        switch (outcome) {
            case SAGA_STARTED -> {
                contextStore.discardAfterPayment(orderNumber);
                if (paired != null) {
                    contextStore.discardAfterPayment(paired);
                }
            }
            case REFUND_DUE -> log.warn("Order {} can no longer take payment {} - it will be refunded",
                    orderNumber, attempt.getTxnRef());
            case ALREADY_RECORDED -> {
                return Code.ALREADY_RECORDED;
            }
        }
        return Code.RECORDED;
    }

    private OrderContext contextOf(String orderNumber, PaymentAttempt attempt) {
        return contextStore.load(orderDomainService.findByOrderNumber(orderNumber)).setPaymentMethod(attempt.getPaymentMethod());
    }

    private Optional<OnlinePaymentProvider> providerFor(String method) {
        return providers.stream().filter(p -> p.isEnabled() && p.methods().contains(method)).findFirst();
    }

    private OnlinePaymentProvider byName(String name) {
        return providers.stream().filter(p -> p.name().equals(name)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown payment provider " + name));
    }

    private static String newTxnRef(String orderNumber) {
        return orderNumber + "-" + Long.toString(ThreadLocalRandom.current().nextLong(1L << 40), 36).toUpperCase(Locale.ROOT);
    }
}
