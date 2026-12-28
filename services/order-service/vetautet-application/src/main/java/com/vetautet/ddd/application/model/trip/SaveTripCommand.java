package com.vetautet.ddd.application.model.trip;

import java.time.LocalDateTime;
import java.util.List;

/**
 * @param id null creates trips
 * @param days how many days in a row the new train runs, the first included; ignored on changes
 */
public record SaveTripCommand(Long id, String originCode, String destinationCode, String trainName,
                              LocalDateTime departure, LocalDateTime arrival, int days, List<SeatClass> seatClasses) {

    /** @param ticketItemId null for a new class; seats and name of an existing one cannot change */
    public record SeatClass(Long ticketItemId, String name, int seats, long priceOriginal, long price) {
    }
}
