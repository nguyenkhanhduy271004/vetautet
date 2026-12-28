package com.vetautet.ddd.application.service.order;

/** The last tickets of a promotion went to other orders between pricing this one and saving it. Nothing was saved. */
public class PromotionSoldOutException extends RuntimeException {

    public PromotionSoldOutException(String orderNumber) {
        super("No promotion tickets left for order " + orderNumber);
    }
}
