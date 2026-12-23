package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One line of the back-office order list. */
@Data
@Accessors(chain = true)
public class AdminOrderRow {

    private String orderNumber;
    private Long userId;
    private int quantity;
    private BigDecimal totalAmount;
    private LocalDateTime orderDate;
    private int status;
    private Integer paymentStatus;
    private String paymentMethod;
    private Integer sagaStatus;
    private String ticketName;
    private String trainName;
    private LocalDateTime departureTime;
    private String originName;
    private String destinationName;
}
