package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.OrderStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** A ticket order - saga aggregate root, in the monthly table {@code ticket_order_yyyyMM}. */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class TicketOrder {

    private Long id;

    /** UNIQUE. Carries yyyyMM so the partition can be derived from it. */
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

    /** Optimistic lock for the status CAS. */
    private int version;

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
