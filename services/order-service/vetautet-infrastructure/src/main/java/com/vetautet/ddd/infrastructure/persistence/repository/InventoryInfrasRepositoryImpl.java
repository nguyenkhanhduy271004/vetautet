package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;
import com.vetautet.ddd.domain.repository.InventoryRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.InventorySqlMapper;
import org.springframework.stereotype.Repository;

@Repository
public class InventoryInfrasRepositoryImpl implements InventoryRepository {

    private final InventorySqlMapper inventorySqlMapper;

    public InventoryInfrasRepositoryImpl(InventorySqlMapper inventorySqlMapper) {
        this.inventorySqlMapper = inventorySqlMapper;
    }

    @Override
    public int insertIfAbsent(InventoryReservation reservation) {
        return inventorySqlMapper.insertIfAbsent(reservation);
    }

    @Override
    public InventoryReservation findByOrderNumber(String orderNumber) {
        return inventorySqlMapper.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean confirm(String orderNumber) {
        return inventorySqlMapper.confirm(orderNumber) > 0;
    }

    @Override
    public boolean reduce(String orderNumber, int quantity) {
        return inventorySqlMapper.reduce(orderNumber, quantity) > 0;
    }

    @Override
    public boolean release(String orderNumber) {
        return inventorySqlMapper.release(orderNumber) > 0;
    }
}
