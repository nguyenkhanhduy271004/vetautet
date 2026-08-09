package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.InventoryStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/**
 * Stock reservation ledger (table {@code inventory_reservation}), one row per order.
 *
 * <p>Records whether the order has actually decremented DB stock, which is what makes both the
 * INVENTORY step and its compensation idempotent.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class InventoryReservation {

    private Long id;
    private String orderNumber;
    private Long ticketItemId;
    private int quantity;

    private int status;

    private LocalDateTime confirmedAt;
    private LocalDateTime releasedAt;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public InventoryStatus statusEnum() {
        return InventoryStatus.fromCode(status);
    }

    public InventoryReservation withStatus(InventoryStatus inventoryStatus) {
        this.status = inventoryStatus.code();
        return this;
    }
}
