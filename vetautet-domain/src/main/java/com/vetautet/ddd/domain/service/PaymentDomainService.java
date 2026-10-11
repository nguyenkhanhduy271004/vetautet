package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;

import java.math.BigDecimal;

public interface PaymentDomainService {

    PaymentTransaction charge(String orderNumber, Long userId, BigDecimal amount, String paymentMethod);

    boolean refund(String orderNumber);

    PaymentTransaction findByOrderNumber(String orderNumber);
}
