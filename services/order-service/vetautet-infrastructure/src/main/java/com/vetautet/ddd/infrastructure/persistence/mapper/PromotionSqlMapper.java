package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.domain.model.valueobject.PromotionUse;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Mapper
public interface PromotionSqlMapper {

    List<Promotion> findAll();

    List<Promotion> findPublic(@Param("now") LocalDateTime now, @Param("startingBefore") LocalDateTime startingBefore);

    Promotion findById(@Param("id") Long id);

    void insert(Promotion promotion);

    void update(Promotion promotion);

    void setPublished(@Param("id") Long id, @Param("published") boolean published);

    void delete(@Param("id") Long id);

    void deleteItems(@Param("promotionId") Long promotionId);

    void insertItems(@Param("promotionId") Long promotionId, @Param("items") List<PromotionItem> items);

    List<PromotionItem> findItems(@Param("promotionId") Long promotionId,
                                  @Param("departingAfter") LocalDateTime departingAfter);

    List<PromotionItem> findSellableItems(@Param("departingAfter") LocalDateTime departingAfter);

    /** @param quantity leaves out promotions with fewer tickets left; null ignores the limits */
    List<RunningSale> findRunningSales(@Param("ids") Collection<Long> ticketItemIds, @Param("now") LocalDateTime now,
                                       @Param("quantity") Integer quantity);

    int addTicketsSold(@Param("id") Long id, @Param("quantity") int quantity);

    void subtractTicketsSold(@Param("id") Long id, @Param("quantity") int quantity);

    void recountTicketsSold(@Param("id") Long id);

    Integer findLimitForShare(@Param("id") Long id);

    void insertUse(PromotionUse use);

    PromotionUse findUse(@Param("orderNumber") String orderNumber);

    void reduceUse(@Param("orderNumber") String orderNumber, @Param("quantity") int quantity);

    void deleteUse(@Param("orderNumber") String orderNumber);
}
