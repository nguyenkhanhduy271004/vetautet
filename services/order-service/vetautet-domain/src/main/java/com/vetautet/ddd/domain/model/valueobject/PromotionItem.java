package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/** A seat class of a trip, with the price a promotion sells it at. salePrice is null outside a promotion. */
@Data
@Accessors(chain = true)
public class PromotionItem {

    private Long ticketItemId;
    private Long tripId;
    private String trainName;
    private LocalDateTime departureTime;
    private String originCode;
    private String originName;
    private String destinationCode;
    private String destinationName;
    private String seatClass;
    private Long regularPrice;
    private Long salePrice;
}
