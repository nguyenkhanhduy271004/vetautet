package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.repository.TicketDetailRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TicketDetailSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

/** Ported from Spring Data JPA to MyBatis; method bodies unchanged so endpoints behave identically. */
@Service
@Slf4j
public class TicketDetailInfrasRepositoryImpl implements TicketDetailRepository {

    @Autowired
    private TicketDetailSqlMapper ticketDetailSqlMapper;

    @Override
    public boolean decreaseStockLevel1(Long ticketId, int quantity) {
        log.info("Run test:decreaseStockLevel1 with: | {}, {}", ticketId, quantity);
        return ticketDetailSqlMapper.decreaseStockLevel1(ticketId, quantity) > 0;
    }

    @Override
    public boolean decreaseStockLevel2(Long ticketId, int quantity) {
        log.info("Run test:decreaseStockLevel2 with: | {}, {}", ticketId, quantity);
        return ticketDetailSqlMapper.decreaseStockLevel2(ticketId, quantity) > 0;
    }

    /**
     * NOTE - pre-existing behaviour preserved on purpose: this delegates to
     * {@code decreaseStockLevel2}, not to the CAS statement, exactly as the JPA version did. So
     * the {@code /order/{id}/{qty}/cas} endpoint is not doing compare-and-set at the DB level, and
     * its oversell protection comes only from the Redis Lua script in front of it.
     *
     * <p>The correct statement exists as {@link TicketDetailSqlMapper#decreaseStockLevel3Cas} -
     * switching the call below to it is a one-line change.
     */
    @Override
    public boolean decreaseStockLevel3Cas(Long ticketId, int oldStockAvailable, int quantity) {
        log.info("Run test:decreaseStockLevel3Cas with: | {}, {}", ticketId, quantity);
        return ticketDetailSqlMapper.decreaseStockLevel2(ticketId, quantity) > 0;
    }

    @Override
    public Optional<TicketDetail> findById(Long id) {
        log.info("Implement Infrastructure : {}", id);
        return Optional.ofNullable(ticketDetailSqlMapper.findById(id));
    }

    @Override
    public int getStockAvailable(Long ticketId) {
        // JPA unboxed a null into a NullPointerException when the row was missing; 0 keeps every
        // successful path identical and fails softly instead.
        Integer stockAvailable = ticketDetailSqlMapper.getStockAvailable(ticketId);
        return stockAvailable == null ? 0 : stockAvailable;
    }

    @Override
    public boolean increaseStock(Long ticketId, int quantity) {
        boolean increased = ticketDetailSqlMapper.increaseStock(ticketId, quantity) > 0;
        if (!increased) {
            log.warn("Stock return for item {} affected no rows - already at stock_initial?", ticketId);
        }
        return increased;
    }

    @Override
    public List<TicketDetail> findSellableItems() {
        return ticketDetailSqlMapper.findSellableItems();
    }
}
