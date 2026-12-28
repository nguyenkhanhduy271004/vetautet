package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.OrderStatus;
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
public class TicketOrder {

    private Long id;

    private String orderNumber;

    private Long userId;
    private Long ticketItemId;
    private int quantity;
    private BigDecimal totalAmount;

    private String terminalId;

    private LocalDateTime orderDate;
    private String orderNotes;

    private int status;

    /** UNIQUE per user within the month - the backstop if the Redis idempotency key is lost. */
    private String idempotencyKey;

    private int version;

    /** The other half of a round trip. */
    private String pairedOrder;

    /** The order whose tickets this one replaces. */
    private String exchangeOf;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public OrderStatus statusEnum() {
        return OrderStatus.fromCode(status);
    }

    public TicketOrder withStatus(OrderStatus orderStatus) {
        this.status = orderStatus.code();
        return this;
    }
}
