package com.vetautet.ddd.application.model.route;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDate;

@Data
@Accessors(chain = true)
public class PriceCalendarEntryDTO {

    private LocalDate date;
    private Long lowestPrice;
}
