package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.ShippingStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class ShippingOrder {

    private Long id;
    private String orderNumber;
    private Long userId;

    private String deliveryMethod;

    private String recipientContact;
    private String recipientName;

    private String trackingCode;

    private int status;

    private String failureReason;

    private LocalDateTime issuedAt;
    private LocalDateTime cancelledAt;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public ShippingStatus statusEnum() {
        return ShippingStatus.fromCode(status);
    }

    public ShippingOrder withStatus(ShippingStatus shippingStatus) {
        this.status = shippingStatus.code();
        return this;
    }
}
