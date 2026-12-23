package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

/** Sales of one route; blank codes group the tickets that belong to no train trip. */
@Data
@Accessors(chain = true)
public class RouteSales {

    private String originCode;
    private String originName;
    private String destinationCode;
    private String destinationName;
    private long revenue;
    private long ticketsSold;
}
