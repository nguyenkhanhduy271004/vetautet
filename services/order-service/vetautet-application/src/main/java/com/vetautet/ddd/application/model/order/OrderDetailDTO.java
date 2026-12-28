package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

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
    private LocalDateTime paymentDeadline;

    private String status;

    private String sagaStep;
    private String sagaStatus;

    private String paymentStatus;
    private String paymentMethod;

    private String shippingStatus;
    private String trackingCode;
    private String recipientName;
    /** Email or phone number, whatever the customer typed. */
    private String recipientContact;

    /** Set once money goes or went back. */
    private BigDecimal refundAmount;

    /** The other half of a round trip. */
    private String pairedOrder;
    /** The order whose tickets this one replaces. */
    private String exchangeOf;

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
        private String passengerType;
        private LocalDateTime returnedAt;
        private BigDecimal refundAmount;
        private String exchangedTo;
        private LocalDateTime usedAt;
    }
}
