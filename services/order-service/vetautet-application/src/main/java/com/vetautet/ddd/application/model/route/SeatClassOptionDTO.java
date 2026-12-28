package com.vetautet.ddd.application.model.route;

import java.util.Map;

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
    /** What it costs outside promotions; priceOriginal is the list price. */
    private Long regularPrice;
    // Live Redis availability where warmed, falling back to the DB's stock_available column -
    // same "Redis is live, DB catches up" relationship the rest of the platform already relies on.
    private int stockAvailable;
    /** The running promotion behind priceFlash; null outside promotions. */
    private String promotionName;
    private LocalDateTime promotionEndsAt;
    /** An order for more tickets than this pays regularPrice; null = no limit. */
    private Integer promotionTicketsLeft;
    /** What each kind of passenger pays right now, by PassengerType name. */
    private Map<String, Long> fares;
}
