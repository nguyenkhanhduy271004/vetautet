package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.model.enums.SagaStatus;
import com.vetautet.ddd.domain.service.SagaDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/** Reports, never repairs: re-driving a saga whose true state is unknown risks a double refund. */
@Component
@Slf4j
public class SagaReconciliationJob {

    private final SagaDomainService sagaDomainService;
    private final int stuckAfterMinutes;
    private final int batchLimit;

    public SagaReconciliationJob(SagaDomainService sagaDomainService,
                                 @Value("${vetautet.saga.stuck-after-minutes:15}") int stuckAfterMinutes,
                                 @Value("${vetautet.saga.reconcile-batch-limit:200}") int batchLimit) {
        this.sagaDomainService = sagaDomainService;
        this.stuckAfterMinutes = stuckAfterMinutes;
        this.batchLimit = batchLimit;
    }

    @Scheduled(cron = "${vetautet.saga.reconcile-cron:0 */5 * * * *}")
    public void reportStuckSagas() {
        try {
            LocalDateTime threshold = LocalDateTime.now().minusMinutes(stuckAfterMinutes);
            List<SagaInstance> stale = sagaDomainService.findStale(threshold, batchLimit);

            if (stale.isEmpty()) {
                log.debug("No stuck sagas found");
                return;
            }

            log.error("Found {} stuck sagas that have not moved for {} minutes",
                    stale.size(), stuckAfterMinutes);
            for (SagaInstance saga : stale) {
                log.error("STUCK SAGA order={} sagaId={} step={} status={} lastError={} updatedAt={}",
                        saga.getOrderNumber(),
                        saga.getSagaId(),
                        saga.currentStepEnum(),
                        saga.statusEnum(),
                        saga.getLastError(),
                        saga.getUpdatedAt());

                if (saga.statusEnum() == SagaStatus.COMPENSATING) {
                    log.error("Order {} is stuck mid-compensation - manual review required",
                            saga.getOrderNumber());
                }
            }
        } catch (Exception e) {
            log.error("Saga reconciliation sweep failed", e);
        }
    }
}
