package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.repository.TicketDetailRepository;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@Slf4j
public class TicketDetailDomainServiceImpl implements TicketDetailDomainService {
    // Call repository in domain

    @Autowired
    private TicketDetailRepository ticketDetailRepository;

    @Override
    public TicketDetail getTicketDetailById(Long ticketId) {
        log.info("Implement Domain : {}", ticketId);
        return ticketDetailRepository.findById(ticketId).orElse(null);
    }

    @Override
    public boolean decreaseStockLevel1(Long ticketId, int quantity) {
        return ticketDetailRepository.decreaseStockLevel1(ticketId, quantity);
    }

    @Override
    public boolean decreaseStockLevel2(Long ticketId, int quantity) {
        return ticketDetailRepository.decreaseStockLevel2(ticketId, quantity);
    }

    @Override
    public boolean decreaseStockLevel3Cas(Long ticketId, int oldStockAvailable, int quantity) {
        return ticketDetailRepository.decreaseStockLevel3Cas(ticketId, oldStockAvailable, quantity);
    }

    @Override
    public int getStockAvailable(Long ticketId) {
        return ticketDetailRepository.getStockAvailable(ticketId);
    }

    @Override
    public boolean increaseStock(Long ticketId, int quantity) {
        return ticketDetailRepository.increaseStock(ticketId, quantity);
    }

    @Override
    public List<TicketDetail> findSellableItems() {
        return ticketDetailRepository.findSellableItems();
    }
}
