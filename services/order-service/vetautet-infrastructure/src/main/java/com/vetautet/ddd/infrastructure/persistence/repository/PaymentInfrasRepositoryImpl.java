package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.PaymentTransaction;
import com.vetautet.ddd.domain.repository.PaymentRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.PaymentSqlMapper;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;

@Repository
public class PaymentInfrasRepositoryImpl implements PaymentRepository {

    private final PaymentSqlMapper paymentSqlMapper;

    public PaymentInfrasRepositoryImpl(PaymentSqlMapper paymentSqlMapper) {
        this.paymentSqlMapper = paymentSqlMapper;
    }

    @Override
    public int insertIfAbsent(PaymentTransaction payment) {
        return paymentSqlMapper.insertIfAbsent(payment);
    }

    @Override
    public PaymentTransaction findByOrderNumber(String orderNumber) {
        return paymentSqlMapper.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean markCaptured(String orderNumber, String gatewayTxnId) {
        return paymentSqlMapper.markCaptured(orderNumber, gatewayTxnId) > 0;
    }

    @Override
    public boolean markFailed(String orderNumber, String reason) {
        return paymentSqlMapper.markFailed(orderNumber, reason) > 0;
    }

    @Override
    public boolean agreeRefund(String orderNumber, BigDecimal refundAmount) {
        return paymentSqlMapper.agreeRefund(orderNumber, refundAmount) > 0;
    }

    @Override
    public boolean markRefunded(String orderNumber) {
        return paymentSqlMapper.markRefunded(orderNumber) > 0;
    }
}
