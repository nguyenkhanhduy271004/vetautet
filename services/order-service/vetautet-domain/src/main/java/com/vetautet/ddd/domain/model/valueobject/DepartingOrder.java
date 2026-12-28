package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class DepartingOrder {

    private String orderNumber;
    private LocalDateTime departureTime;
}
