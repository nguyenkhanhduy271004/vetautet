package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.Station;

import java.util.List;
import java.util.Optional;

public interface StationRepository {

    List<Station> findAll();

    Optional<Station> findByCode(String code);

    Optional<Station> findById(Long id);
}
