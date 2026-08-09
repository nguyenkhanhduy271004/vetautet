package com.vetautet.ddd.domain.exception;

/**
 * Not enough stock in MySQL during the INVENTORY step - only happens when Redis and MySQL have
 * drifted apart. Throwing rolls the reservation row back and pushes the saga into compensation.
 */
public class InsufficientStockException extends BusinessException {

    public static final String CODE = "INSUFFICIENT_STOCK";

    public InsufficientStockException(Long ticketItemId, int quantity) {
        super(CODE, "Not enough stock for ticket item " + ticketItemId + ", requested " + quantity);
    }
}
