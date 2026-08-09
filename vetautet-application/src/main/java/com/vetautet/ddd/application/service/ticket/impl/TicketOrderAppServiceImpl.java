package com.vetautet.ddd.application.service.ticket.impl;

import com.vetautet.ddd.application.service.ticket.TicketOrderAppService;
import com.vetautet.ddd.application.service.ticket.cache.StockOrderCacheService;
import com.vetautet.ddd.application.service.ticket.cache.TicketDetailCacheService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;

/**
 * The original stock-level endpoints, behaviour unchanged.
 *
 * <p>The two lock exceptions being caught changed type with the move off JPA. Hibernate's
 * {@code PessimisticLockException} and JPA's {@code LockTimeoutException} left with the ORM;
 * their MyBatis equivalents are Spring's {@link PessimisticLockingFailureException} and
 * {@link CannotAcquireLockException}, which the MyBatis exception translator raises for the same
 * underlying MySQL errors (1213 deadlock, 1205 lock wait timeout). Same conditions caught, same
 * outcome returned.
 */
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
        try {
            int checkAvailable = stockOrderCacheService.decreaseStockCacheByLUA(ticketId, quantity);
            if (checkAvailable == 0) {
                log.info("Ticket with id: {} is not available", ticketId);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel1(ticketId, quantity);

        } catch (CannotAcquireLockException e) {
            // Must come first: it is a subclass of PessimisticLockingFailureException, so the
            // broader catch below would otherwise swallow it and this block would be unreachable.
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

    @Override
    public boolean decreaseStockLevel2(Long ticketId, int quantity) {
        try {
            int stockAvailable = ticketDetailDomainService.getStockAvailable(ticketId);
            if (stockAvailable < quantity) {
                log.info("Case: stockAvailable < quantity | {}, {}", stockAvailable, quantity);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel2(ticketId, quantity);

        } catch (CannotAcquireLockException e) {
            // Must come first: it is a subclass of PessimisticLockingFailureException, so the
            // broader catch below would otherwise swallow it and this block would be unreachable.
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

    @Override
    public boolean decreaseStockLevel3Cas(Long ticketId, int quantity) {
        try {
            int stockAvailable = stockOrderCacheService.decreaseStockCacheByLUA(ticketId, quantity);
            if (stockAvailable == 0) {
                log.info("Case: stockAvailable < quantity | {}, {}", stockAvailable, quantity);
                return false;
            }
            return ticketDetailDomainService.decreaseStockLevel3Cas(ticketId, stockAvailable, quantity);

        } catch (CannotAcquireLockException e) {
            // Must come first: it is a subclass of PessimisticLockingFailureException, so the
            // broader catch below would otherwise swallow it and this block would be unreachable.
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
