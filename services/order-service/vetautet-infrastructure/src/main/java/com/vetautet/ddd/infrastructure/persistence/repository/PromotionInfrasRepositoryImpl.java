package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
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
            mapper.update(promotion);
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
        if (ticketItemIds.isEmpty()) {
            return Map.of();
        }
        return mapper.findRunningSales(ticketItemIds, now).stream().collect(Collectors.toMap(
                RunningSale::getTicketItemId, Function.identity(),
                BinaryOperator.minBy(Comparator.comparingLong(RunningSale::getSalePrice))));
    }
}
