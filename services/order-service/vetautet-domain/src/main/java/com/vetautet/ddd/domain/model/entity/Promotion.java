package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.PromotionKind;
import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/** A flash sale or special event. Applies to orders placed in [startsAt, endsAt) while published. */
@Data
@Accessors(chain = true)
public class Promotion {

    /** Tickets are priced in whole thousands of VND. */
    private static final long PRICE_STEP = 1000;

    private Long id;
    private PromotionKind kind;
    private String name;
    private String description;
    private int discountPercent;
    private LocalDateTime startsAt;
    private LocalDateTime endsAt;
    private boolean published;
    private int itemCount;

    /** Rounded down to a whole thousand, in the customer's favour. */
    public long salePriceOf(long regularPrice) {
        long discounted = regularPrice * (100 - discountPercent) / 100;
        return Math.max(PRICE_STEP, discounted / PRICE_STEP * PRICE_STEP);
    }
}
