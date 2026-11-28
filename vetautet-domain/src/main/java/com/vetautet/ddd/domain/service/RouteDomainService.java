package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.Route;

public interface RouteDomainService {

    Route findById(Long id);

    // Returns null if no such origin/destination pair exists in the route catalog.
    Route findByStationCodes(String originCode, String destinationCode);
}
