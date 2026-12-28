package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.PaymentAttemptStatus;
import lombok.Data;
import lombok.experimental.Accessors;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One trip of a customer to a payment page. An order may have several; at most one ends up paying for it. */
@Data
@Accessors(chain = true)
public class PaymentAttempt {

    private Long id;
    /** Our reference at the provider (vnp_TxnRef / MoMo orderId), new for every attempt. */
    private String txnRef;
    private String orderNumber;
    /** The other half of a round trip, paid with the same payment. */
    private String pairedOrder;
    private Long userId;
    private String provider;
    private String paymentMethod;
    private BigDecimal amount;
    private PaymentAttemptStatus status;
    private String providerTxnId;
    private String failureCode;
    /** Where the customer's browser or app goes after the payment page. */
    private String returnUrl;
    /** Whole seconds: VNPAY needs exactly this time again to query or refund. */
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;
    private LocalDateTime updatedAt;

    /** VND has no decimals; throws rather than rounding money. */
    public long amountInVnd() {
        return amount.longValueExact();
    }
}
