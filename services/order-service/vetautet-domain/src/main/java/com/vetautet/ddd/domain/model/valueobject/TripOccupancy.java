package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/** Seats held by live orders against the seats of an upcoming trip. */
@Data
@Accessors(chain = true)
public class TripOccupancy {

    private Long tripId;
    private String trainName;
    private LocalDateTime departureTime;
    private String originName;
    private String destinationName;
    private int seatsTotal;
    private int seatsHeld;
}
