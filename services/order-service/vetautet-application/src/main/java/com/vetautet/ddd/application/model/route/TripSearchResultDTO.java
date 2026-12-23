package com.vetautet.ddd.application.model.route;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Accessors(chain = true)
public class TripSearchResultDTO {

    private Long tripId;
    private String trainName;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    private String originCode;
    private String originName;
    private String destinationCode;
    private String destinationName;
    private List<SeatClassOptionDTO> seatClasses;
    private Long lowestPrice;
}
