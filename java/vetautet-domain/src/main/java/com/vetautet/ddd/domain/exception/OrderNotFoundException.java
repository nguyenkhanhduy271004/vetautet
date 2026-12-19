package com.vetautet.ddd.domain.exception;

public class OrderNotFoundException extends BusinessException {

    public static final String CODE = "ORDER_NOT_FOUND";

    public OrderNotFoundException(String orderNumber) {
        super(CODE, "Order not found: " + orderNumber);
    }
}
