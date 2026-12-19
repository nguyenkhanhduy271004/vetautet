package com.vetautet.ddd.application.saga;

import com.vetautet.ddd.application.messaging.OrderContext;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class SagaEvent {

    private String orderNumber;
    private SagaStep step;

    private boolean compensate;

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
