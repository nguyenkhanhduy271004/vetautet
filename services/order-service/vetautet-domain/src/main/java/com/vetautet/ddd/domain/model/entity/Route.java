package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class Route {

    private Long id;
    private Long originStationId;
    private Long destinationStationId;
    private Integer distanceKm;
    private LocalDateTime updatedAt;
    private LocalDateTime createdAt;
}
