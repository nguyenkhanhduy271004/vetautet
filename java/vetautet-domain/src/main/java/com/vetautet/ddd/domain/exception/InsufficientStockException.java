package com.vetautet.ddd.domain.exception;

public class InsufficientStockException extends BusinessException {

    public static final String CODE = "INSUFFICIENT_STOCK";

    public InsufficientStockException(Long ticketItemId, int quantity) {
        super(CODE, "Not enough stock for ticket item " + ticketItemId + ", requested " + quantity);
    }
}
