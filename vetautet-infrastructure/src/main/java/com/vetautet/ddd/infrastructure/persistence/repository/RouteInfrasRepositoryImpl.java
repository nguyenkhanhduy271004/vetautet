package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.Route;
import com.vetautet.ddd.domain.repository.RouteRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.RouteSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@Slf4j
public class RouteInfrasRepositoryImpl implements RouteRepository {

    @Autowired
    private RouteSqlMapper routeSqlMapper;

    @Override
    public Optional<Route> findById(Long id) {
        return Optional.ofNullable(routeSqlMapper.findById(id));
    }

    @Override
    public Optional<Route> findByStationCodes(String originCode, String destinationCode) {
        return Optional.ofNullable(routeSqlMapper.findByStationCodes(originCode, destinationCode));
    }
}
