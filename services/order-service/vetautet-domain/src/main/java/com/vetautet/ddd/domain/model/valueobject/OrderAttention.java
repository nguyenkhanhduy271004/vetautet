package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

/** Orders an operator has to look at. */
@Data
@Accessors(chain = true)
public class OrderAttention {

    private long paidWithoutTicket;
    private long compensationFailed;
    private long stuck;
}
