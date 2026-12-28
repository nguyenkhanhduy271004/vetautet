package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;

public interface PromotionRepository {

    /** Newest start first. */
    List<Promotion> findAll();

    /** Published promotions that are running or start before {@code startingBefore}, soonest end first. */
    List<Promotion> findPublic(LocalDateTime now, LocalDateTime startingBefore);

    Promotion findById(Long id);

    /** Inserts when the id is null (and sets it), updates otherwise. */
    void save(Promotion promotion);

    void setPublished(Long id, boolean published);

    void delete(Long id);

    /** @param departingAfter drops trips that already left; null keeps all */
    List<PromotionItem> findItems(Long promotionId, LocalDateTime departingAfter);

    void replaceItems(Long promotionId, List<PromotionItem> items);

    /** Seat classes on sale of trips that have not left yet: what a promotion can be applied to. */
    List<PromotionItem> findSellableItems(LocalDateTime departingAfter);

    /** The lowest running price per ticket item, sold out or not; items without a running promotion are absent. */
    Map<Long, RunningSale> findRunningSales(Collection<Long> ticketItemIds, LocalDateTime now);

    /** The same, but only promotions that still have {@code quantity} tickets for one order. */
    Map<Long, RunningSale> findAvailableSales(Collection<Long> ticketItemIds, LocalDateTime now, int quantity);

    /**
     * Takes the order's tickets out of the promotion, in the transaction that saves the order.
     *
     * @return false when there are not enough left
     */
    boolean takeTickets(RunningSale sale, String orderNumber, int quantity);

    /** Gives the tickets of a closed order back to its promotion, if it had one. Repeating it changes nothing. */
    void returnTickets(String orderNumber);

    /** Gives back some of the tickets of an order that keeps others. */
    void returnTickets(String orderNumber, int quantity);
}
