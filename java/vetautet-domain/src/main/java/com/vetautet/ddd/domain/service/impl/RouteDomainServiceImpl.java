package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.Route;
import com.vetautet.ddd.domain.repository.RouteRepository;
import com.vetautet.ddd.domain.service.RouteDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class RouteDomainServiceImpl implements RouteDomainService {

    @Autowired
    private RouteRepository routeRepository;

    @Override
    public Route findById(Long id) {
        return routeRepository.findById(id).orElse(null);
    }

    @Override
    public Route findByStationCodes(String originCode, String destinationCode) {
        return routeRepository.findByStationCodes(originCode, destinationCode).orElse(null);
    }
}
