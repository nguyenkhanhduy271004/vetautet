package com.vetautet.ddd.application.model.route;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.experimental.Accessors;

import java.util.List;

@Data
@Accessors(chain = true)
@AllArgsConstructor
public class SearchTripsResultDTO {

    private List<TripSearchResultDTO> trips;
    private int total;
    private int page;
    private int limit;
}
