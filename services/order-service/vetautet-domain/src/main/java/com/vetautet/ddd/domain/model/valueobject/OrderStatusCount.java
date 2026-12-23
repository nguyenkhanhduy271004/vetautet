package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

/** Number of orders per status code. */
@Data
@Accessors(chain = true)
public class OrderStatusCount {

    private int status;
    private long total;
}
