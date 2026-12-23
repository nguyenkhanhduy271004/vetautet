package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDate;

/** Captured revenue of the orders placed on one day. */
@Data
@Accessors(chain = true)
public class DailySales {

    private LocalDate date;
    private long revenue;
    private long paidOrders;
    private long ticketsSold;
}
