package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.Station;
import com.vetautet.ddd.domain.repository.StationRepository;
import com.vetautet.ddd.domain.service.StationDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@Slf4j
public class StationDomainServiceImpl implements StationDomainService {

    @Autowired
    private StationRepository stationRepository;

    @Override
    public List<Station> listAll() {
        return stationRepository.findAll();
    }

    @Override
    public Station findByCode(String code) {
        return stationRepository.findByCode(code).orElse(null);
    }

    @Override
    public Station findById(Long id) {
        return stationRepository.findById(id).orElse(null);
    }
}
