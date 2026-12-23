package com.vetautet.ddd.domain.model.valueobject;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDate;

// One row per calendar day for TrainTripSqlMapper.priceCalendar: cheapest price_flash across every
// seat class of every trip on that day for one origin/destination route.
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class PriceCalendarRow {

    private LocalDate date;
    private Long lowestPrice;
}
