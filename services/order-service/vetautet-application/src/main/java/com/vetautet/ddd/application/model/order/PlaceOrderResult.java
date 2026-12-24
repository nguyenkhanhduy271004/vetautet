package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
public class PlaceOrderResult {

    private boolean accepted;
    private String orderNumber;

    private String failureCode;
    private String message;

    private LocalDateTime paymentDeadline;

    /** Set when the customer still has to pay on this page; the order is not paid yet. */
    private String paymentUrl;

    public static PlaceOrderResult accepted(String orderNumber) {
        return new PlaceOrderResult()
                .setAccepted(true)
                .setOrderNumber(orderNumber)
                .setMessage("Order accepted, processing");
    }

    public static PlaceOrderResult duplicate(String orderNumber) {
        return new PlaceOrderResult()
                .setAccepted(true)
                .setOrderNumber(orderNumber)
                .setMessage("Order already placed with this idempotency key");
    }

    public static PlaceOrderResult rejected(String failureCode, String message) {
        return new PlaceOrderResult()
                .setAccepted(false)
                .setFailureCode(failureCode)
                .setMessage(message);
    }
}
