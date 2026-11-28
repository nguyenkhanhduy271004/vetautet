package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.Route;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RouteSqlMapper {

    // Returns null if no such origin/destination station pair has a route.
    Route findByStationCodes(@Param("originCode") String originCode, @Param("destinationCode") String destinationCode);

    Route findById(@Param("id") Long id);

    void insert(Route route);
}
