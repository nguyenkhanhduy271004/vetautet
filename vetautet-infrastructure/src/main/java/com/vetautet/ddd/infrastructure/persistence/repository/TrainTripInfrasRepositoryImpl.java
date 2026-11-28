package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.repository.TrainTripRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TrainTripSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@Slf4j
public class TrainTripInfrasRepositoryImpl implements TrainTripRepository {

    @Autowired
    private TrainTripSqlMapper trainTripSqlMapper;

    @Override
    public Optional<TrainTrip> findById(Long id) {
        return Optional.ofNullable(trainTripSqlMapper.findById(id));
    }
}
