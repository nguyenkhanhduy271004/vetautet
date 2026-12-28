package com.vetautet.ddd.application.service.route.impl;

import com.vetautet.ddd.domain.model.enums.PassengerType;

import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.model.route.SeatClassOptionDTO;
import com.vetautet.ddd.application.model.route.StationDTO;
import com.vetautet.ddd.application.model.route.TripSearchResultDTO;
import com.vetautet.ddd.application.service.route.RouteSearchAppService;
import com.vetautet.ddd.domain.model.entity.Route;
import com.vetautet.ddd.domain.model.entity.Station;
import com.vetautet.ddd.domain.model.valueobject.PriceCalendarRow;
import com.vetautet.ddd.domain.model.valueobject.RunningSale;
import com.vetautet.ddd.domain.model.valueobject.TripSearchRow;
import com.vetautet.ddd.domain.service.RouteDomainService;
import com.vetautet.ddd.domain.service.StationDomainService;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import com.vetautet.ddd.domain.repository.TrainTripRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

// Backs the public, unauthenticated read RPCs (ListStations/SearchTrips/GetTrip/GetPriceCalendar).
@Service
@Slf4j
public class RouteSearchAppServiceImpl implements RouteSearchAppService {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    @Autowired
    private StationDomainService stationDomainService;

    @Autowired
    private RouteDomainService routeDomainService;

    @Autowired
    private TrainTripRepository trainTripRepository;

    @Autowired
    private StockReservationPort stockReservation;

    @Autowired
    private PromotionRepository promotionRepository;

    @Override
    public List<StationDTO> listStations() {
        return stationDomainService.listAll().stream()
                .map(RouteSearchAppServiceImpl::toStationDTO)
                .collect(Collectors.toList());
    }

    @Override
    public SearchTripsResultDTO searchTrips(String originCode, String destinationCode, LocalDate date,
                                             int page, int limit, String seatClass, Long minPrice, Long maxPrice,
                                             String timeOfDay, String sort) {
        int effectivePage = page <= 0 ? 1 : page;
        int effectiveLimit = limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, MAX_LIMIT);
        int offset = (effectivePage - 1) * effectiveLimit;

        // Fail fast when the two stations are not connected by any route at all, instead of
        // running the full join query just to get zero rows back.
        Route route = routeDomainService.findByStationCodes(originCode, destinationCode);
        if (route == null) {
            log.debug("No route between {} and {} - skipping trip search", originCode, destinationCode);
            return new SearchTripsResultDTO(Collections.emptyList(), 0, effectivePage, effectiveLimit);
        }

        List<TripSearchRow> rows = trainTripRepository.searchTrips(originCode, destinationCode, date, seatClass,
                minPrice, maxPrice, timeOfDay, sort, effectiveLimit, offset);
        long total = trainTripRepository.countSearchTrips(originCode, destinationCode, date, seatClass, minPrice, maxPrice, timeOfDay);

        return new SearchTripsResultDTO(groupByTrip(rows), (int) total, effectivePage, effectiveLimit);
    }

    @Override
    public TripSearchResultDTO getTrip(Long tripId) {
        if (tripId == null || tripId <= 0) {
            return null;
        }
        List<TripSearchResultDTO> trips = groupByTrip(trainTripRepository.findTripRows(tripId));
        return trips.isEmpty() ? null : trips.get(0);
    }

    // Collects the flat trip x seat-class rows the mapper returns into one TripSearchResultDTO per
    // trip, each carrying its list of seat classes - the grouping the DB query deliberately leaves
    // to this layer. Per seat class, prefers the LIVE Redis stock count over the DB's stock_available
    // column (same "Redis is the live authority, DB catches up" pattern TicketDetailAppServiceImpl
    // already uses for listTickets()), falling back to the DB value only if Redis has nothing yet.
    private List<TripSearchResultDTO> groupByTrip(List<TripSearchRow> rows) {
        Map<Long, RunningSale> sales = promotionRepository.findAvailableSales(
                rows.stream().map(TripSearchRow::getTicketItemId).toList(), LocalDateTime.now(), 1);
        Map<Long, TripSearchResultDTO> byTrip = new LinkedHashMap<>();
        for (TripSearchRow row : rows) {
            TripSearchResultDTO trip = byTrip.computeIfAbsent(row.getTripId(), tripId -> new TripSearchResultDTO()
                    .setTripId(row.getTripId())
                    .setTrainName(row.getTrainName())
                    .setDepartureTime(row.getDepartureTime())
                    .setArrivalTime(row.getArrivalTime())
                    .setOriginCode(row.getOriginCode())
                    .setOriginName(row.getOriginName())
                    .setDestinationCode(row.getDestinationCode())
                    .setDestinationName(row.getDestinationName())
                    .setSeatClasses(new ArrayList<>()));

            Integer liveStock = stockReservation.getStock(row.getTicketItemId());
            int stockAvailable = liveStock != null ? liveStock
                    : (row.getStockAvailable() == null ? 0 : row.getStockAvailable());

            RunningSale sale = sales.get(row.getTicketItemId());
            trip.getSeatClasses().add(new SeatClassOptionDTO()
                    .setTicketItemId(row.getTicketItemId())
                    .setSeatClass(row.getSeatClass())
                    .setPriceOriginal(row.getPriceOriginal())
                    .setPriceFlash(row.getPriceFlash())
                    .setRegularPrice(row.getRegularPrice())
                    .setStockAvailable(stockAvailable)
                    .setFares(faresOf(row))
                    .setPromotionName(sale == null ? null : sale.getPromotionName())
                    .setPromotionEndsAt(sale == null ? null : sale.getEndsAt())
                    .setPromotionTicketsLeft(sale == null ? null : sale.getTicketsLeft()));
        }

        for (TripSearchResultDTO trip : byTrip.values()) {
            long lowest = trip.getSeatClasses().stream()
                    .map(SeatClassOptionDTO::getPriceFlash)
                    .filter(Objects::nonNull)
                    .mapToLong(Long::longValue)
                    .min()
                    .orElse(0L);
            trip.setLowestPrice(lowest);
        }
        return new ArrayList<>(byTrip.values());
    }

    @Override
    public List<PriceCalendarEntryDTO> getPriceCalendar(String originCode, String destinationCode, YearMonth month) {
        LocalDate monthStart = month.atDay(1);
        LocalDate monthEnd = month.atEndOfMonth();

        List<PriceCalendarRow> rows = trainTripRepository.priceCalendar(originCode, destinationCode, monthStart, monthEnd);
        Map<LocalDate, Long> lowestPriceByDate = new HashMap<>();
        for (PriceCalendarRow row : rows) {
            lowestPriceByDate.put(row.getDate(), row.getLowestPrice());
        }

        // Fills in every day of the month, not just the ones with matching trips - 0 means "no
        // trips that day", exactly as PriceCalendarEntry.lowest_price documents in the proto.
        List<PriceCalendarEntryDTO> entries = new ArrayList<>();
        for (LocalDate day = monthStart; !day.isAfter(monthEnd); day = day.plusDays(1)) {
            entries.add(new PriceCalendarEntryDTO()
                    .setDate(day)
                    .setLowestPrice(lowestPriceByDate.getOrDefault(day, 0L)));
        }
        return entries;
    }

    private static Map<String, Long> faresOf(TripSearchRow row) {
        Map<String, Long> fares = new LinkedHashMap<>();
        for (PassengerType type : PassengerType.values()) {
            fares.put(type.name(), type.price(row.getRegularPrice(), row.getPriceFlash()));
        }
        return fares;
    }

    private static StationDTO toStationDTO(Station station) {
        return new StationDTO()
                .setId(station.getId())
                .setCode(station.getCode())
                .setName(station.getName())
                .setRegion(station.getRegion());
    }
}
