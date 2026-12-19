package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class PayOrderCommand {

    private Long userId;
    private String paymentMethod;
}
