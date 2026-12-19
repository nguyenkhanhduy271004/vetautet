package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.Station;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface StationSqlMapper {

    List<Station> findAll();

    Station findByCode(@Param("code") String code);

    Station findById(@Param("id") Long id);

    void insert(Station station);
}
