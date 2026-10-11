package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;

public interface ShippingRepository {

    int insertIfAbsent(ShippingOrder shipping);

    ShippingOrder findByOrderNumber(String orderNumber);

    boolean markIssued(String orderNumber, String trackingCode);

    boolean markCancelled(String orderNumber, String reason);
}
