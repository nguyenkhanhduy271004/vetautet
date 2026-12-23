package com.vetautet.ddd.application.model.route;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
public class SeatClassOptionDTO {

    private Long ticketItemId;
    private String seatClass;
    private Long priceOriginal;
    /** What a customer pays right now, a running promotion included. */
    private Long priceFlash;
    // Live Redis availability where warmed, falling back to the DB's stock_available column -
    // same "Redis is live, DB catches up" relationship the rest of the platform already relies on.
    private int stockAvailable;
    /** The running promotion behind priceFlash; null outside promotions. */
    private String promotionName;
    private LocalDateTime promotionEndsAt;
}
