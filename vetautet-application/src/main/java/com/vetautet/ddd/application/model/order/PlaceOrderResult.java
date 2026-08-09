package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

/**
 * Result of the place-order use case.
 *
 * <p>{@code accepted} means the order was recorded and the saga started - not that the customer
 * holds a ticket. Payment, stock settlement and issuance happen asynchronously; the client polls
 * the order status for the final outcome.
 */
@Data
@Accessors(chain = true)
public class PlaceOrderResult {

    private boolean accepted;
    private String orderNumber;

    /** SOLD_OUT, USER_LIMIT_EXCEEDED, DUPLICATE_IN_PROGRESS, STOCK_NOT_WARMED, INVALID_REQUEST. */
    private String failureCode;
    private String message;

    public static PlaceOrderResult accepted(String orderNumber) {
        return new PlaceOrderResult()
                .setAccepted(true)
                .setOrderNumber(orderNumber)
                .setMessage("Order accepted, processing");
    }

    /** A retry of a request that already produced an order. */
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
