package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

/** How many tickets of a promotion an open or completed order holds. */
@Data
@Accessors(chain = true)
public class PromotionUse {

    private String orderNumber;
    private Long promotionId;
    private int quantity;
}
