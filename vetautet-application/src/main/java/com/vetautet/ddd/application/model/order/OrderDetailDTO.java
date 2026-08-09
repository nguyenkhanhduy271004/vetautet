package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Read model of an order, assembled across the order, payment, shipping and saga tables. */
@Data
@Accessors(chain = true)
public class OrderDetailDTO {

    private String orderNumber;
    private Long userId;
    private Long ticketItemId;
    private int quantity;
    private BigDecimal totalAmount;
    private String terminalId;
    private LocalDateTime orderDate;
    private String orderNotes;

    private String status;

    /** Where the saga currently is - useful while the order is still being processed. */
    private String sagaStep;
    private String sagaStatus;

    private String paymentStatus;
    private String paymentMethod;

    private String shippingStatus;
    private String trackingCode;

    private List<PassengerDTO> passengers;

    @Data
    @Accessors(chain = true)
    public static class PassengerDTO {

        private String passengerName;
        private String passengerId;
        private String departureStation;
        private String arrivalStation;
        private LocalDateTime departureTime;
        private String seatClass;
        private String seatNumber;
        private BigDecimal ticketPrice;
    }
}
