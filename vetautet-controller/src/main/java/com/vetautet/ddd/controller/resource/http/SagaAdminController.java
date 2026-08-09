package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;
import com.vetautet.ddd.infrastructure.persistence.partition.MonthlyPartitionManager;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Operational endpoints, read-only except for the partition roll-forward. There is deliberately no
 * "force-complete this saga" or "reset this stock counter" - repair belongs in a reviewed runbook,
 * not an HTTP call.
 *
 * <p>Not authenticated here; put it behind an internal route or add auth before exposing it.
 */
@RestController
@RequestMapping("/api/admin/saga")
@Slf4j
public class SagaAdminController {

    private final SagaDomainService sagaDomainService;
    private final StockRedisRepository stockRedisRepository;
    private final MonthlyPartitionManager monthlyPartitionManager;

    public SagaAdminController(SagaDomainService sagaDomainService,
                               StockRedisRepository stockRedisRepository,
                               MonthlyPartitionManager monthlyPartitionManager) {
        this.sagaDomainService = sagaDomainService;
        this.stockRedisRepository = stockRedisRepository;
        this.monthlyPartitionManager = monthlyPartitionManager;
    }

    @GetMapping("/{orderNumber}")
    public ResultMessage<Map<String, Object>> inspectSaga(@PathVariable("orderNumber") String orderNumber) {
        SagaInstance saga = sagaDomainService.findByOrderNumber(orderNumber);
        if (saga == null) {
            log.info("Saga inspection: no saga for order {}", orderNumber);
            return ResultUtil.data(Map.of("found", false));
        }
        return ResultUtil.data(Map.of(
                "found", true,
                "sagaId", saga.getSagaId(),
                "orderNumber", saga.getOrderNumber(),
                "step", saga.currentStepEnum().name(),
                "status", saga.statusEnum().name(),
                "version", saga.getVersion(),
                "lastError", saga.getLastError() == null ? "" : saga.getLastError(),
                "updatedAt", String.valueOf(saga.getUpdatedAt())));
    }

    /** A null value means the warm-up job has not run for this ticket class. */
    @GetMapping("/stock/{ticketItemId}")
    public ResultMessage<Map<String, Object>> inspectStock(@PathVariable("ticketItemId") Long ticketItemId) {
        Integer stock = stockRedisRepository.getStock(ticketItemId);
        return ResultUtil.data(Map.of(
                "ticketItemId", ticketItemId,
                "redisStock", stock == null ? -1 : stock,
                "warmed", stock != null));
    }

    @PostMapping("/partitions/ensure")
    public ResultMessage<String> ensurePartitions() {
        log.info("Manual partition roll-forward requested");
        monthlyPartitionManager.ensureUpcomingPartitions();
        return ResultUtil.data("Monthly partitions ensured");
    }
}
