package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.Station;
import com.vetautet.ddd.domain.repository.StationRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.StationSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
@Slf4j
public class StationInfrasRepositoryImpl implements StationRepository {

    @Autowired
    private StationSqlMapper stationSqlMapper;

    @Override
    public List<Station> findAll() {
        return stationSqlMapper.findAll();
    }

    @Override
    public Optional<Station> findByCode(String code) {
        return Optional.ofNullable(stationSqlMapper.findByCode(code));
    }

    @Override
    public Optional<Station> findById(Long id) {
        return Optional.ofNullable(stationSqlMapper.findById(id));
    }
}
