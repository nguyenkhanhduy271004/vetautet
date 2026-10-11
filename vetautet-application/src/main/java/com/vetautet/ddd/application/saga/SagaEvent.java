package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import lombok.Data;
import lombok.experimental.Accessors;

/**
 * One message shape for every saga step - a command going out, or a reply coming back.
 *
 * <p>Correlated purely by {@code orderNumber}: Kafka keeps every message for one order on the same
 * partition (it is used as the message key), so there is no need for a separate saga id to route
 * these, only to identify the saga row in the database.
 */
@Data
@Accessors(chain = true)
public class SagaEvent {

    private String orderNumber;
    private SagaStep step;

    /** false = run this step forward, true = undo it. */
    private boolean compensate;

    /** Only meaningful on a reply: did the step (or its undo) succeed? */
    private boolean success;
    private String reason;

    private OrderContext context;

    public static SagaEvent command(String orderNumber, SagaStep step, OrderContext context) {
        return new SagaEvent().setOrderNumber(orderNumber).setStep(step).setContext(context);
    }

    public static SagaEvent compensateCommand(String orderNumber, SagaStep step, OrderContext context) {
        return new SagaEvent()
                .setOrderNumber(orderNumber).setStep(step).setCompensate(true).setContext(context);
    }

    /** Builds the reply to this very message, carried back over the shared reply topic. */
    public SagaEvent reply(boolean ok, String failureReason) {
        return new SagaEvent()
                .setOrderNumber(orderNumber)
                .setStep(step)
                .setCompensate(compensate)
                .setSuccess(ok)
                .setReason(failureReason)
                .setContext(context);
    }
}
