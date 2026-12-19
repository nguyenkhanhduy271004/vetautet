package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.repository.ShippingRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.ShippingSqlMapper;
import org.springframework.stereotype.Repository;

@Repository
public class ShippingInfrasRepositoryImpl implements ShippingRepository {

    private final ShippingSqlMapper shippingSqlMapper;

    public ShippingInfrasRepositoryImpl(ShippingSqlMapper shippingSqlMapper) {
        this.shippingSqlMapper = shippingSqlMapper;
    }

    @Override
    public int insertIfAbsent(ShippingOrder shipping) {
        return shippingSqlMapper.insertIfAbsent(shipping);
    }

    @Override
    public ShippingOrder findByOrderNumber(String orderNumber) {
        return shippingSqlMapper.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean markIssued(String orderNumber, String trackingCode) {
        return shippingSqlMapper.markIssued(orderNumber, trackingCode) > 0;
    }

    @Override
    public boolean markCancelled(String orderNumber, String reason) {
        return shippingSqlMapper.markCancelled(orderNumber, reason) > 0;
    }
}
