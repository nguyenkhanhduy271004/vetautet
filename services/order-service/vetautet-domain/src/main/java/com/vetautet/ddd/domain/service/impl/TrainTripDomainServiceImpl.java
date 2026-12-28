package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.model.entity.Route;
import com.vetautet.ddd.domain.model.entity.Station;
import com.vetautet.ddd.domain.model.entity.TrainTrip;
import com.vetautet.ddd.domain.model.valueobject.TripRouteInfo;
import com.vetautet.ddd.domain.repository.RouteRepository;
import com.vetautet.ddd.domain.repository.StationRepository;
import com.vetautet.ddd.domain.repository.TrainTripRepository;
import com.vetautet.ddd.domain.service.TrainTripDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

// OrderAppServiceImpl's one hard dependency on the new route/schedule catalog: resolves a
// trip-linked ticket_item's real train/route/station data for PlaceOrder to stamp onto passengers.
@Service
@Slf4j
public class TrainTripDomainServiceImpl implements TrainTripDomainService {

    @Autowired
    private TrainTripRepository trainTripRepository;

    @Autowired
    private RouteRepository routeRepository;

    @Autowired
    private StationRepository stationRepository;

    @Override
    public TripRouteInfo getTripRouteInfo(Long tripId) {
        if (tripId == null) {
            return null;
        }

        TrainTrip trip = trainTripRepository.findById(tripId).orElse(null);
        if (trip == null) {
            log.warn("No train_trip found for id {}", tripId);
            return null;
        }

        Route route = routeRepository.findById(trip.getRouteId()).orElse(null);
        if (route == null) {
            log.warn("train_trip {} points at route {} which does not exist", tripId, trip.getRouteId());
            return null;
        }

        Station origin = stationRepository.findById(route.getOriginStationId()).orElse(null);
        Station destination = stationRepository.findById(route.getDestinationStationId()).orElse(null);
        if (origin == null || destination == null) {
            log.warn("route {} points at a missing station (origin={}, destination={})",
                    route.getId(), route.getOriginStationId(), route.getDestinationStationId());
            return null;
        }

        return new TripRouteInfo(
                trip.getTrainName(),
                origin.getCode(),
                destination.getCode(),
                trip.getDepartureTime(),
                trip.getArrivalTime())
                .setCancelled(trip.getStatus() == 0);
    }
}
