package com.vetautet.ddd.application.model.order;

import java.math.BigDecimal;

import lombok.Data;
import lombok.experimental.Accessors;

import java.util.List;

@Data
@Accessors(chain = true)
public class PlaceOrderCommand {

    private Long userId;
    private Long ticketItemId;
    private int quantity;
    /** The price per ticket the customer saw; a higher one is refused. Null = not checked. */
    private Long expectedUnitPrice;
    /** The same for the whole order, concessions included. Null = not checked. */
    private Long expectedTotal;

    /** An unpaid order of the same customer that this one makes a round trip with. */
    private String pairedWith;
    /** Tickets this order replaces; null for an ordinary order. */
    private Exchange exchange;

    private String idempotencyKey;

    private String paymentMethod;
    private String deliveryMethod;
    private String recipientName;
    private String recipientContact;

    private String terminalId;
    private String orderNotes;

    private List<PassengerCommand> passengers;

    /** @param paid what each replaced ticket cost, in the order of the passengers */
    public record Exchange(String orderNumber, List<Long> itemIds, List<BigDecimal> paid, long feePerTicket) {
    }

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
        private String passengerType;
    }
}
