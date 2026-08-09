package com.vetautet.ddd.domain.exception;

/** The order was not found in the monthly table its order number points at. */
public class OrderNotFoundException extends BusinessException {

    public static final String CODE = "ORDER_NOT_FOUND";

    public OrderNotFoundException(String orderNumber) {
        super(CODE, "Order not found: " + orderNumber);
    }
}
