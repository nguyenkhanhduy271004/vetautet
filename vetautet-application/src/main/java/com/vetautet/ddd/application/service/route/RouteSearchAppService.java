package com.vetautet.ddd.application.service.route;

import com.vetautet.ddd.application.model.route.PriceCalendarEntryDTO;
import com.vetautet.ddd.application.model.route.SearchTripsResultDTO;
import com.vetautet.ddd.application.model.route.StationDTO;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

public interface RouteSearchAppService {

    List<StationDTO> listStations();

    SearchTripsResultDTO searchTrips(String originCode, String destinationCode, LocalDate date,
                                      int page, int limit, String seatClass, Long minPrice, Long maxPrice,
                                      String timeOfDay, String sort);

    List<PriceCalendarEntryDTO> getPriceCalendar(String originCode, String destinationCode, YearMonth month);
}
