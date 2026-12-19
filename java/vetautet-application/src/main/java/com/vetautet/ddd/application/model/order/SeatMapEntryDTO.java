package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class SeatMapEntryDTO {

    private String seatNumber;
    private boolean available;
}
