package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;

import java.time.LocalDateTime;

/** One seat class of a trip, for the back office: cancelled and departed trips included. */
@Data
public class TripAdminRow {

    private Long tripId;
    private String trainName;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    private int status;
    private String originCode;
    private String originName;
    private String destinationCode;
    private String destinationName;
    private Long ticketItemId;
    private String seatClass;
    private long priceOriginal;
    private long price;
    private int seatsTotal;
    /** Seats of paid orders and of those still awaiting payment. */
    private int seatsHeld;
}
