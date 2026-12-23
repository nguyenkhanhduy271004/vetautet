package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.Route;

import java.util.Optional;

public interface RouteRepository {

    Optional<Route> findById(Long id);

    Optional<Route> findByStationCodes(String originCode, String destinationCode);
}
