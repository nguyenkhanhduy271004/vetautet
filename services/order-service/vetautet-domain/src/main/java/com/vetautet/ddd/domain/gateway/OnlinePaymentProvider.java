package com.vetautet.ddd.domain.gateway;

import com.vetautet.ddd.domain.model.entity.PaymentAttempt;

import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** A provider whose own page takes the money: the customer is redirected there and the result comes back later. */
public interface OnlinePaymentProvider {

    /** Stored with every attempt and used in the callback URLs, e.g. "vnpay". */
    String name();

    /** Payment methods of ours that go through this provider. */
    Set<String> methods();

    /** False when no merchant keys are configured; those methods then stay simulated. */
    boolean isEnabled();

    /** URL of the page where the customer pays. Throws {@link ProviderException} when the provider refuses. */
    String createPaymentUrl(PaymentAttempt attempt, CheckoutInfo info);

    /** Reads an IPN or a return redirect. Empty when the signature is wrong: nothing in it can be trusted. */
    Optional<PaymentReport> readCallback(Map<String, String> params);

    PaymentReport query(PaymentAttempt attempt);

    /** Full refund. Must be safe to repeat. */
    PaymentGateway.RefundResult refund(PaymentAttempt attempt);

    /** @param callbackBaseUrl public address of the BFF, without a trailing slash */
    record CheckoutInfo(String clientIp, String locale, String callbackBaseUrl) {
    }

    enum PaymentState { PAID, PENDING, FAILED }

    record PaymentReport(String txnRef, long amount, PaymentState state, String providerTxnId, String code) {
    }

    class ProviderException extends RuntimeException {
        public ProviderException(String message) {
            super(message);
        }

        public ProviderException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
