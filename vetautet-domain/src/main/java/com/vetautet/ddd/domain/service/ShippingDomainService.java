package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;

/** Ticket issuance / delivery business logic - the saga's SHIPPING step. */
public interface ShippingDomainService {

    /**
     * Issue the tickets for an order. Idempotent on the order number.
     *
     * @return the delivery row after processing (ISSUED, or PENDING with a failure reason)
     */
    ShippingOrder arrangeShipping(String orderNumber, Long userId, String deliveryMethod,
                                  String recipientName, String recipientContact);

    /**
     * Revoke the tickets - compensation for the SHIPPING step.
     *
     * @return true if cancelled (or if nothing had been issued)
     */
    boolean cancelShipping(String orderNumber, String reason);

    ShippingOrder findByOrderNumber(String orderNumber);
}
