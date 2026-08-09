package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.model.enums.SagaStep;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/**
 * Durable saga state (table {@code saga_instance}) - survives a pod dying mid-flight.
 *
 * <p>{@code version} drives compare-and-swap, so two concurrent messages cannot both advance
 * the same saga.
 */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class SagaInstance {

    private Long id;

    private String sagaId;

    private String orderNumber;

    /** Step currently awaiting a reply. */
    private int currentStep;

    private int status;

    private String payload;

    private String lastError;

    private int version;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public SagaStep currentStepEnum() {
        return SagaStep.fromOrder(currentStep);
    }

    public SagaStatus statusEnum() {
        return SagaStatus.fromCode(status);
    }

    public SagaInstance withStep(SagaStep step) {
        this.currentStep = step.order();
        return this;
    }

    public SagaInstance withStatus(SagaStatus sagaStatus) {
        this.status = sagaStatus.code();
        return this;
    }

    public boolean isCompensating() {
        return statusEnum() == SagaStatus.COMPENSATING;
    }
}
