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

    private String passengerType;
    /** Set when this ticket alone was returned or exchanged; a returned order only changes its own status. */
    private LocalDateTime returnedAt;
    private BigDecimal refundAmount;
    /** The order replacing this ticket: awaiting payment until returnedAt is set. */
    private String exchangedTo;
    private LocalDateTime usedAt;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public boolean isActive() {
        return returnedAt == null;
    }
}
