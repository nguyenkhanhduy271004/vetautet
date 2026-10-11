package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;

public interface ShippingDomainService {

    ShippingOrder arrangeShipping(String orderNumber, Long userId, String deliveryMethod,
                                  String recipientName, String recipientContact);

    boolean cancelShipping(String orderNumber, String reason);

    ShippingOrder findByOrderNumber(String orderNumber);
}
