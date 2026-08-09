package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * One ticket within an order - one row per passenger, in {@code ticket_order_details_yyyyMM}.
 *
 * <p>UNIQUE {@code (ticket_item_id, seat_number)} guards against two orders holding one seat.
 */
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

    /** Economy / Business / First. */
    private String seatClass;
    private String seatNumber;

    private BigDecimal ticketPrice;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
