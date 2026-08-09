package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/**
 * Per-step saga journal (table {@code saga_step_log}).
 *
 * <p>Doubles as the duplicate-suppression latch: {@code message_id} is UNIQUE, so a message
 * redelivered by Kafka is recognised and skipped.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class SagaStepLog {

    private Long id;
    private String sagaId;
    private String orderNumber;

    private int step;

    /** SUCCESS / FAILED / COMPENSATED. */
    private String result;

    /** UNIQUE - the idempotency latch. */
    private String messageId;

    private String detail;

    private LocalDateTime createdAt;
}
