package com.vetautet.ddd.domain.model.valueobject;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

// What OrderAppServiceImpl needs from a trip-linked ticket_item to fill in real passenger rows
// (station/time) instead of trusting whatever the client sent - looked up once per placeOrder call.
@Data
@Accessors(chain = true)
public class TripRouteInfo {

    private String trainName;
    private String originStationCode;
    private String destinationStationCode;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    /** Called off by the railway: nothing more is sold for it. */
    private boolean cancelled;

    public TripRouteInfo(String trainName, String originStationCode, String destinationStationCode,
                         LocalDateTime departureTime, LocalDateTime arrivalTime) {
        this.trainName = trainName;
        this.originStationCode = originStationCode;
        this.destinationStationCode = destinationStationCode;
        this.departureTime = departureTime;
        this.arrivalTime = arrivalTime;
    }
}
