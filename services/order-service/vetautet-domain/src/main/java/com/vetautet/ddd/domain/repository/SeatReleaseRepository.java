package com.vetautet.ddd.domain.repository;

import com.vetautet.ddd.domain.model.entity.SeatRelease;

import java.util.List;

public interface SeatReleaseRepository {

    void insert(SeatRelease release);

    List<SeatRelease> find(int limit);

    void delete(String releaseKey);
}
