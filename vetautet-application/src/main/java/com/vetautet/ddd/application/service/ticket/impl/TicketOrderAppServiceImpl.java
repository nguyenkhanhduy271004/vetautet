package com.vetautet.ddd.application.service.ticket.impl;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;

import com.vetautet.ddd.application.service.ticket.TicketOrderAppService;
import com.vetautet.ddd.application.service.ticket.cache.StockOrderCacheService;
import com.vetautet.ddd.application.service.ticket.cache.TicketDetailCacheService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;

import java.util.function.Supplier;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
public class TicketOrderAppServiceImpl implements TicketOrderAppService {

    @Autowired
    private TicketDetailDomainService ticketDetailDomainService;

    @Autowired
    private TicketDetailCacheService ticketDetailCacheService;

    @Autowired
    private StockOrderCacheService stockOrderCacheService;

    @Override
    public boolean decreaseStockLevel1(Long ticketId, int quantity) {
        return guardAgainstLockFailures(ticketId, () -> {
            int checkAvailable = stockOrderCacheService.decreaseStockCacheByLUA(ticketId, quantity);
            if (checkAvailable == 0) {
                log.info("Ticket with id: {} is not available", ticketId);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel1(ticketId, quantity);
        });
    }

    @Override
    public boolean decreaseStockLevel2(Long ticketId, int quantity) {
        return guardAgainstLockFailures(ticketId, () -> {
            int stockAvailable = ticketDetailDomainService.getStockAvailable(ticketId);
            if (stockAvailable < quantity) {
                log.info("Case: stockAvailable < quantity | {}, {}", stockAvailable, quantity);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel2(ticketId, quantity);
        });
    }

    @Override
    public boolean decreaseStockLevel3Cas(Long ticketId, int quantity) {
        return guardAgainstLockFailures(ticketId, () -> {
            int stockAvailable = stockOrderCacheService.decreaseStockCacheByLUA(ticketId, quantity);
            if (stockAvailable == 0) {
                log.info("Case: stockAvailable < quantity | {}, {}", stockAvailable, quantity);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel3Cas(ticketId, stockAvailable, quantity);
        });
    }

    private boolean guardAgainstLockFailures(Long ticketId, Supplier<Boolean> operation) {
        try {
            return operation.get();
        } catch (CannotAcquireLockException e) {
            // Must precede the PessimisticLockingFailureException catch: it is a subclass.
            log.error("Lock timeout while processing ticketId={}", ticketId, e);
            return false;
        } catch (PessimisticLockingFailureException e) {
            log.warn("Pessimistic Locking failed for ticketId={}", ticketId, e);
            return false;
        } catch (Exception e) {
            log.error("Unexpected error when decreasing stock for ticketId={}", ticketId, e);
            return false;
        }
    }
}
