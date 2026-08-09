package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;

/**
 * Persistence port for ticket issuance / delivery requests.
 *
 * <p>Single table, not partitioned by month.
 */
public interface ShippingRepository {

    /**
     * Create the delivery request if the order does not have one yet.
     *
     * @return number of rows written: 0 means it already existed
     */
    int insertIfAbsent(ShippingOrder shipping);

    ShippingOrder findByOrderNumber(String orderNumber);

    /** PENDING -> ISSUED. */
    boolean markIssued(String orderNumber, String trackingCode);

    /** -> CANCELLED, the compensating action of the SHIPPING step. */
    boolean markCancelled(String orderNumber, String reason);
}
