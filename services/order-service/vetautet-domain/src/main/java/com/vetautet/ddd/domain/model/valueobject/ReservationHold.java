package com.vetautet.ddd.domain.model.valueobject;

import java.util.List;

/** Inventory taken for an order that is not known to be saved yet. No seat numbers for count-based items. */
public record ReservationHold(String orderNumber, Long userId, int quantity, List<String> seatNumbers) {
}
