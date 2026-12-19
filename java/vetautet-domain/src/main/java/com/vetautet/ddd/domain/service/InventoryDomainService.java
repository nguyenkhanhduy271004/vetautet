package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.InventoryReservation;

public interface InventoryDomainService {

    boolean confirmStock(String orderNumber, Long ticketItemId, int quantity);

    boolean releaseStock(String orderNumber);

    InventoryReservation findReservation(String orderNumber);
}
