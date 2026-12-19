package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class TicketOrderItem {

    private Long id;
    private Long ticketItemId;
    private String orderNumber;

    private String passengerName;
    private String passengerId;

    private String departureStation;
    private String arrivalStation;
    private LocalDateTime departureTime;

    private String seatClass;
    private String seatNumber;

    private BigDecimal ticketPrice;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
