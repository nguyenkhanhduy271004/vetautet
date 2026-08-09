package com.vetautet.ddd.application.messaging;

import com.vetautet.ddd.domain.model.enums.SagaStep;
import com.vetautet.ddd.domain.model.enums.StepResult;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.util.UUID;

/**
 * One envelope for both saga commands and replies, so the orchestrator only ever has to look at
 * {@link #messageId} to deduplicate, whichever topic the message arrived on.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class SagaMessage {

    /** Written to {@code saga_step_log.message_id} (UNIQUE) - the consumer-side dedup key. */
    private String messageId;

    private String sagaId;

    /** Also the Kafka key, so one order's messages keep their relative order. */
    private String orderNumber;

    private SagaStep step;

    private SagaAction action;

    /** Only meaningful on replies. */
    private StepResult result;

    private String errorCode;
    private String errorMessage;

    private OrderContext context;

    private long timestamp;

    public static SagaMessage command(String sagaId, String orderNumber, SagaStep step,
                                      SagaAction action, OrderContext context) {
        return new SagaMessage()
                .setMessageId(UUID.randomUUID().toString())
                .setSagaId(sagaId)
                .setOrderNumber(orderNumber)
                .setStep(step)
                .setAction(action)
                .setContext(context)
                .setTimestamp(System.currentTimeMillis());
    }

    /** Carries the context forward so later steps still have it. */
    public SagaMessage reply(StepResult stepResult, String errorCode, String errorMessage) {
        return new SagaMessage()
                .setMessageId(UUID.randomUUID().toString())
                .setSagaId(this.sagaId)
                .setOrderNumber(this.orderNumber)
                .setStep(this.step)
                .setAction(this.action)
                .setResult(stepResult)
                .setErrorCode(errorCode)
                .setErrorMessage(errorMessage)
                .setContext(this.context)
                .setTimestamp(System.currentTimeMillis());
    }

    public boolean isCompensation() {
        return action == SagaAction.COMPENSATE;
    }
}
