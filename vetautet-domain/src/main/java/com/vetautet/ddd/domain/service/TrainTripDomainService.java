package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;

public interface TrainTripDomainService {

    // Returns null if the trip doesn't exist (callers must treat that as "not a trip-linked item").
    TripRouteInfo getTripRouteInfo(Long tripId);
}
