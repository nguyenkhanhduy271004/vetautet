package com.vetautet.ddd.application.model.route;

import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class SeatClassOptionDTO {

    private Long ticketItemId;
    private String seatClass;
    private Long priceOriginal;
    private Long priceFlash;
    // Live Redis availability where warmed, falling back to the DB's stock_available column -
    // same "Redis is live, DB catches up" relationship the rest of the platform already relies on.
    private int stockAvailable;
}
