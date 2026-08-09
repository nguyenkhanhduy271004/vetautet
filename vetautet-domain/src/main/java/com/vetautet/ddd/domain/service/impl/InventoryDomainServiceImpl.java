package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.exception.InsufficientStockException;
import com.vetautet.ddd.domain.model.entity.InventoryReservation;
import com.vetautet.ddd.domain.model.enums.InventoryStatus;
import com.vetautet.ddd.domain.repository.InventoryRepository;
import com.vetautet.ddd.domain.repository.TicketDetailRepository;
import com.vetautet.ddd.domain.service.InventoryDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class InventoryDomainServiceImpl implements InventoryDomainService {

    private final InventoryRepository inventoryRepository;
    private final TicketDetailRepository ticketDetailRepository;

    public InventoryDomainServiceImpl(InventoryRepository inventoryRepository,
                                      TicketDetailRepository ticketDetailRepository) {
        this.inventoryRepository = inventoryRepository;
        this.ticketDetailRepository = ticketDetailRepository;
    }

    /**
     * Writes the ledger row <b>before</b> decrementing stock, and the order must not be swapped:
     * the other way round, a redelivered message would decrement first and only then discover the
     * ledger row already existed, silently losing stock with nobody to give it back.
     *
     * <p>Both run in one transaction, so a short-stock exception also rolls the ledger row back
     * and leaves a later retry free to start over.
     */
    @Override
    @Transactional
    public boolean confirmStock(String orderNumber, Long ticketItemId, int quantity) {
        log.debug("Confirming stock for order {} - item {}, qty {}", orderNumber, ticketItemId, quantity);

        InventoryReservation existing = inventoryRepository.findByOrderNumber(orderNumber);
        if (existing != null) {
            log.info("Order {} already has a {} reservation - not decrementing again",
                    orderNumber, existing.statusEnum());
            return existing.statusEnum() == InventoryStatus.CONFIRMED;
        }

        InventoryReservation reservation = new InventoryReservation()
                .setOrderNumber(orderNumber)
                .setTicketItemId(ticketItemId)
                .setQuantity(quantity)
                .withStatus(InventoryStatus.RESERVED);

        if (inventoryRepository.insertIfAbsent(reservation) == 0) {
            existing = inventoryRepository.findByOrderNumber(orderNumber);
            log.info("Concurrent consumer already reserved order {} - status {}",
                    orderNumber, existing == null ? "UNKNOWN" : existing.statusEnum());
            return existing != null && existing.statusEnum() == InventoryStatus.CONFIRMED;
        }

        // Conditional UPDATE (stock_available >= quantity): concurrent transactions cannot both
        // take more than what is left, MySQL serialises them on the row lock.
        if (!ticketDetailRepository.decreaseStockLevel1(ticketItemId, quantity)) {
            log.error("MySQL stock short for order {} (item {}, qty {}) - Redis and DB have drifted",
                    orderNumber, ticketItemId, quantity);
            throw new InsufficientStockException(ticketItemId, quantity);
        }

        inventoryRepository.confirm(orderNumber);
        log.info("Stock committed for order {} - item {}, qty {}", orderNumber, ticketItemId, quantity);
        return true;
    }

    @Override
    @Transactional
    public boolean releaseStock(String orderNumber) {
        InventoryReservation reservation = inventoryRepository.findByOrderNumber(orderNumber);

        if (reservation == null) {
            log.info("Order {} never decremented DB stock - nothing to return", orderNumber);
            return true;
        }
        if (reservation.statusEnum() == InventoryStatus.RELEASED) {
            log.info("Order {} stock already released - skipping", orderNumber);
            return true;
        }

        boolean stockWasDeducted = reservation.statusEnum() == InventoryStatus.CONFIRMED;

        // Only the caller that wins this conditional UPDATE may add stock back; the loser must
        // not, or stock would inflate on every redelivery.
        if (!inventoryRepository.release(orderNumber)) {
            log.info("Order {} was just released by another thread - skipping", orderNumber);
            return true;
        }

        if (stockWasDeducted) {
            ticketDetailRepository.increaseStock(reservation.getTicketItemId(), reservation.getQuantity());
            log.info("Returned {} tickets to item {} (order {})",
                    reservation.getQuantity(), reservation.getTicketItemId(), orderNumber);
        } else {
            log.info("Order {} was reserved but never confirmed - released without returning stock",
                    orderNumber);
        }
        return true;
    }

    @Override
    public InventoryReservation findReservation(String orderNumber) {
        return inventoryRepository.findByOrderNumber(orderNumber);
    }
}
