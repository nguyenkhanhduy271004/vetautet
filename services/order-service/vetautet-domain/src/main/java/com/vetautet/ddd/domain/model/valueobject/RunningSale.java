package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/** The promotion price a ticket item sells at right now. */
@Data
@Accessors(chain = true)
public class RunningSale {

    private Long ticketItemId;
    private Long promotionId;
    private long salePrice;
    private String promotionName;
    private LocalDateTime endsAt;
    /** How many tickets are left at this price; null = no limit. */
    private Integer ticketsLeft;
}
