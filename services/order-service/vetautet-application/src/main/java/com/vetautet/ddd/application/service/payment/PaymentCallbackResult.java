package com.vetautet.ddd.application.service.payment;

/** Outcome of an IPN or a return redirect. Everything after {@code code} is empty unless the attempt is known. */
public record PaymentCallbackResult(Code code, String orderNumber, boolean paid, String returnUrl) {

    public enum Code { RECORDED, ALREADY_RECORDED, NOT_FOUND, INVALID_AMOUNT, INVALID_SIGNATURE }

    static PaymentCallbackResult of(Code code) {
        return new PaymentCallbackResult(code, "", false, "");
    }
}
