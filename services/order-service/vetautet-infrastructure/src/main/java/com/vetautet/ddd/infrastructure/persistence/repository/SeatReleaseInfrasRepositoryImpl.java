package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.model.entity.SeatRelease;
import com.vetautet.ddd.domain.repository.SeatReleaseRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.SeatReleaseSqlMapper;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class SeatReleaseInfrasRepositoryImpl implements SeatReleaseRepository {

    private final SeatReleaseSqlMapper mapper;

    public SeatReleaseInfrasRepositoryImpl(SeatReleaseSqlMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public void insert(SeatRelease release) {
        mapper.insert(release);
    }

    @Override
    public List<SeatRelease> find(int limit) {
        return mapper.find(limit);
    }

    @Override
    public void delete(String releaseKey) {
        mapper.delete(releaseKey);
    }
}
