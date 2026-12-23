package com.vetautet.ddd.application.service.promotion;

import com.vetautet.ddd.application.model.promotion.PromotionDetailDTO;
import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;

import java.util.List;

/** Flash sales and special events. Rule violations throw IllegalArgumentException. */
public interface PromotionAppService {

    List<Promotion> list();

    /** Running and soon-to-start promotions with the trips customers can still book. */
    List<PromotionDetailDTO> listPublic();

    /** Null when there is no such promotion. */
    PromotionDetailDTO get(Long id);

    List<PromotionItem> sellableItems();

    /** Creates (null id) or replaces a promotion; sale prices are computed here, never taken from the caller. */
    PromotionDetailDTO save(Promotion promotion, List<Long> ticketItemIds);

    PromotionDetailDTO setPublished(Long id, boolean published);

    /** Only drafts can be deleted. */
    void delete(Long id);
}
