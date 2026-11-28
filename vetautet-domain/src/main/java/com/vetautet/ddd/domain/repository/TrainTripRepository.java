package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.TrainTrip;

import java.util.Optional;

public interface TrainTripRepository {

    Optional<TrainTrip> findById(Long id);
}
