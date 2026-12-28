package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.domain.model.valueobject.PromotionUse;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.PromotionSqlMapper;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.BinaryOperator;
import java.util.function.Function;
import java.util.stream.Collectors;

@Repository
public class PromotionInfrasRepositoryImpl implements PromotionRepository {

    private final PromotionSqlMapper mapper;

    public PromotionInfrasRepositoryImpl(PromotionSqlMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public List<Promotion> findAll() {
        return mapper.findAll();
    }

    @Override
    public List<Promotion> findPublic(LocalDateTime now, LocalDateTime startingBefore) {
        return mapper.findPublic(now, startingBefore);
    }

    @Override
    public Promotion findById(Long id) {
        return mapper.findById(id);
    }

    @Override
    public void save(Promotion promotion) {
        if (promotion.getId() == null) {
            mapper.insert(promotion);
        } else {
            // Locks the row, so no order can take tickets between the new limit and the recount.
            mapper.update(promotion);
            mapper.recountTicketsSold(promotion.getId());
        }
    }

    @Override
    public void setPublished(Long id, boolean published) {
        mapper.setPublished(id, published);
    }

    @Override
    public void delete(Long id) {
        mapper.deleteItems(id);
        mapper.delete(id);
    }

    @Override
    public List<PromotionItem> findItems(Long promotionId, LocalDateTime departingAfter) {
        return mapper.findItems(promotionId, departingAfter);
    }

    @Override
    public void replaceItems(Long promotionId, List<PromotionItem> items) {
        mapper.deleteItems(promotionId);
        if (!items.isEmpty()) {
            mapper.insertItems(promotionId, items);
        }
    }

    @Override
    public List<PromotionItem> findSellableItems(LocalDateTime departingAfter) {
        return mapper.findSellableItems(departingAfter);
    }

    @Override
    public Map<Long, RunningSale> findRunningSales(Collection<Long> ticketItemIds, LocalDateTime now) {
        return lowestSales(ticketItemIds, now, null);
    }

    @Override
    public Map<Long, RunningSale> findAvailableSales(Collection<Long> ticketItemIds, LocalDateTime now, int quantity) {
        return lowestSales(ticketItemIds, now, quantity);
    }

    private Map<Long, RunningSale> lowestSales(Collection<Long> ticketItemIds, LocalDateTime now, Integer quantity) {
        if (ticketItemIds.isEmpty()) {
            return Map.of();
        }
        return mapper.findRunningSales(ticketItemIds, now, quantity).stream().collect(Collectors.toMap(
                RunningSale::getTicketItemId, Function.identity(),
                BinaryOperator.minBy(Comparator.comparingLong(RunningSale::getSalePrice))));
    }

    @Override
    public boolean takeTickets(RunningSale sale, String orderNumber, int quantity) {
        if (sale.getTicketsLeft() != null) {
            if (mapper.addTicketsSold(sale.getPromotionId(), quantity) == 0) {
                return false;
            }
        } else {
            // No counter to update, so orders do not queue up; the shared lock only keeps out an admin setting a limit.
            Integer limit = mapper.findLimitForShare(sale.getPromotionId());
            if (limit == null || limit > 0) {
                return false;
            }
        }
        mapper.insertUse(new PromotionUse()
                .setOrderNumber(orderNumber).setPromotionId(sale.getPromotionId()).setQuantity(quantity));
        return true;
    }

    @Override
    public void returnTickets(String orderNumber, int quantity) {
        PromotionUse use = quantity == 0 ? null : mapper.findUse(orderNumber);
        if (use == null) {
            return;
        }
        if (use.getQuantity() <= quantity) {
            returnTickets(orderNumber);
            return;
        }
        mapper.subtractTicketsSold(use.getPromotionId(), quantity);
        mapper.reduceUse(orderNumber, quantity);
    }

    @Override
    public void returnTickets(String orderNumber) {
        PromotionUse use = mapper.findUse(orderNumber);
        if (use == null) {
            return;
        }
        // The promotion first, as everywhere else: two transactions locking in opposite order would deadlock.
        mapper.subtractTicketsSold(use.getPromotionId(), use.getQuantity());
        mapper.deleteUse(orderNumber);
    }
}
