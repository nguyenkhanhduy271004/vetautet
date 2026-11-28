package com.vetautet.ddd.application.service.route.impl;

import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.model.route.SeatClassOptionDTO;
import com.vetautet.ddd.application.model.route.StationDTO;
import com.vetautet.ddd.application.model.route.TripSearchResultDTO;
import com.vetautet.ddd.application.service.route.RouteSearchAppService;
import com.vetautet.ddd.domain.model.entity.Route;
import com.vetautet.ddd.domain.model.entity.Station;
import com.vetautet.ddd.domain.model.valueobject.PriceCalendarRow;
import com.vetautet.ddd.domain.model.valueobject.TripSearchRow;
import com.vetautet.ddd.domain.service.RouteDomainService;
import com.vetautet.ddd.domain.service.StationDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.persistence.mapper.TrainTripSqlMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

// Backs the 3 public, unauthenticated read RPCs (ListStations/SearchTrips/GetPriceCalendar).
// The search query itself is complex, hand-built SQL best left in one place (TrainTripSqlMapper),
// so - like WarmupDataBeforeEvent injecting SeatSqlMapper directly - this application service
// injects it directly rather than wrapping it behind another domain-service layer that would add
// nothing but indirection. Station/route lookups that are simple key-value reads still go through
// the normal repository-pattern domain services.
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
    private TrainTripSqlMapper trainTripSqlMapper;

    @Autowired
    private StockRedisRepository stockRedisRepository;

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

        List<TripSearchRow> rows = trainTripSqlMapper.searchTrips(originCode, destinationCode, date, seatClass,
                minPrice, maxPrice, timeOfDay, sort, effectiveLimit, offset);
        long total = trainTripSqlMapper.countSearchTrips(originCode, destinationCode, date, seatClass, minPrice, maxPrice, timeOfDay);

        return new SearchTripsResultDTO(groupByTrip(rows), (int) total, effectivePage, effectiveLimit);
    }

    // Collects the flat trip x seat-class rows the mapper returns into one TripSearchResultDTO per
    // trip, each carrying its list of seat classes - the grouping the DB query deliberately leaves
    // to this layer. Per seat class, prefers the LIVE Redis stock count over the DB's stock_available
    // column (same "Redis is the live authority, DB catches up" pattern TicketDetailAppServiceImpl
    // already uses for listTickets()), falling back to the DB value only if Redis has nothing yet.
    private List<TripSearchResultDTO> groupByTrip(List<TripSearchRow> rows) {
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

            Integer liveStock = stockRedisRepository.getStock(row.getTicketItemId());
            int stockAvailable = liveStock != null ? liveStock
                    : (row.getStockAvailable() == null ? 0 : row.getStockAvailable());

            trip.getSeatClasses().add(new SeatClassOptionDTO()
                    .setTicketItemId(row.getTicketItemId())
                    .setSeatClass(row.getSeatClass())
                    .setPriceOriginal(row.getPriceOriginal())
                    .setPriceFlash(row.getPriceFlash())
                    .setStockAvailable(stockAvailable));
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

        List<PriceCalendarRow> rows = trainTripSqlMapper.priceCalendar(originCode, destinationCode, monthStart, monthEnd);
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

    private static StationDTO toStationDTO(Station station) {
        return new StationDTO()
                .setId(station.getId())
                .setCode(station.getCode())
                .setName(station.getName())
                .setRegion(station.getRegion());
    }
}
