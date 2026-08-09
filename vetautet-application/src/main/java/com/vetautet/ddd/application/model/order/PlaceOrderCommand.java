package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

import java.util.List;

/** Input of the place-order use case. */
@Data
@Accessors(chain = true)
public class PlaceOrderCommand {

    private Long userId;
    private Long ticketItemId;
    private int quantity;

    /**
     * The client must send the <b>same</b> value when retrying the same booking. A fresh key per
     * attempt defeats the mechanism and the customer ends up with two orders.
     */
    private String idempotencyKey;

    private String paymentMethod;
    private String deliveryMethod;
    private String recipientName;
    private String recipientContact;

    private String terminalId;
    private String orderNotes;

    /** One entry per passenger; when present the count must match {@link #quantity}. */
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
