package com.vetautet.ddd.application.model.promotion;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;

import java.util.List;

public record PromotionDetailDTO(Promotion promotion, List<PromotionItem> items) {
}
