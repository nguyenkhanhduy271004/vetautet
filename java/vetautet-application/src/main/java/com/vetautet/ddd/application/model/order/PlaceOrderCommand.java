package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

import java.util.List;

@Data
@Accessors(chain = true)
public class PlaceOrderCommand {

    private Long userId;
    private Long ticketItemId;
    private int quantity;

    private String idempotencyKey;

    private String paymentMethod;
    private String deliveryMethod;
    private String recipientName;
    private String recipientContact;

    private String terminalId;
    private String orderNotes;

    private List<PassengerCommand> passengers;

    @Data
    @Accessors(chain = true)
    public static class PassengerCommand {

        private String passengerName;
        private String passengerId;
        private String departureStation;
        private String arrivalStation;
        private String departureTime;
        private String seatClass;
        private String seatNumber;
    }
}
