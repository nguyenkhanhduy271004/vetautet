package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

/** Money and volume of one reporting period. Revenue counts captured payments only. */
@Data
@Accessors(chain = true)
public class SalesTotals {

    private long revenue;
    private long paidOrders;
    private long ticketsSold;
    private long placedOrders;
}
