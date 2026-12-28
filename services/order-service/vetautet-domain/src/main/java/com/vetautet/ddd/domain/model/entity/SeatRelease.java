package com.vetautet.ddd.domain.model.entity;

import lombok.Data;
import lombok.experimental.Accessors;

/** Seats MySQL has already let go of and Redis still has to take back. */
@Data
@Accessors(chain = true)
public class SeatRelease {

    private String releaseKey;
    private Long ticketItemId;
    private Long userId;
    /** Comma separated. */
    private String seatNumbers;
}
