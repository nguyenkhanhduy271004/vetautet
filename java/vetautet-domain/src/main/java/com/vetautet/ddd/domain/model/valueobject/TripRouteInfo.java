package com.vetautet.ddd.domain.model.valueobject;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

// What OrderAppServiceImpl needs from a trip-linked ticket_item to fill in real passenger rows
// (station/time) instead of trusting whatever the client sent - looked up once per placeOrder call.
@Data
@Accessors(chain = true)
@AllArgsConstructor
public class TripRouteInfo {

    private String trainName;
    private String originStationCode;
    private String destinationStationCode;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
}
