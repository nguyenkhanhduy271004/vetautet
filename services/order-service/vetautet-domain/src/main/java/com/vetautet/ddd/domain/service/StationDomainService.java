package com.vetautet.ddd.domain.service;

import com.vetautet.ddd.domain.model.entity.Station;

import java.util.List;

public interface StationDomainService {

    List<Station> listAll();

    Station findByCode(String code);

    Station findById(Long id);
}
