package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.PaymentStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Payment transaction (table {@code payment_transaction}).
 *
 * <p>{@code orderNumber} is UNIQUE - that constraint is what makes the PAYMENT step idempotent
 * under Kafka redelivery.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class PaymentTransaction {

    private Long id;
    private String orderNumber;
    private Long userId;

    private BigDecimal amount;

    private String paymentMethod;

    private String gatewayTxnId;

    private int status;

    private String failureReason;

    private LocalDateTime paidAt;
    private LocalDateTime refundedAt;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public PaymentStatus statusEnum() {
        return PaymentStatus.fromCode(status);
    }

    public PaymentTransaction withStatus(PaymentStatus paymentStatus) {
        this.status = paymentStatus.code();
        return this;
    }
}
