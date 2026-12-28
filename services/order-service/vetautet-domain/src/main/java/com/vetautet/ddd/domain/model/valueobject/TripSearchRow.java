package com.vetautet.ddd.domain.model.valueobject;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

// One row per trip x seat-class, exactly what TrainTripSqlMapper.searchTrips joins together
// (train_trip + route + station x2 + ticket_item). Lives in the domain module (not
// vetautet-application) because the mapper that produces it sits in vetautet-infrastructure,
// which does not depend on vetautet-application - mirrors how TripRouteInfo already crosses the
// infra/application boundary. RouteSearchAppServiceImpl groups these flat rows into one
// TripSearchResultDTO per trip_id.
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class TripSearchRow {

    private Long tripId;
    private String trainName;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    private String originCode;
    private String originName;
    private String destinationCode;
    private String destinationName;

    private Long ticketItemId;
    private String seatClass;
    private Long priceOriginal;
    private Long priceFlash;
    private Long regularPrice;
    private Integer stockAvailable;
}
