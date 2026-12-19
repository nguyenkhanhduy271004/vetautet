package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import com.vetautet.ddd.domain.model.entity.SagaInstance;
import com.vetautet.ddd.domain.service.SagaDomainService;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.port.PartitionMaintenancePort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/saga")
@Slf4j
public class SagaAdminController {

    private final SagaDomainService sagaDomainService;
    private final StockReservationPort stockReservation;
    private final PartitionMaintenancePort partitionMaintenance;

    public SagaAdminController(SagaDomainService sagaDomainService,
                               StockReservationPort stockReservation,
                               PartitionMaintenancePort partitionMaintenance) {
        this.sagaDomainService = sagaDomainService;
        this.stockReservation = stockReservation;
        this.partitionMaintenance = partitionMaintenance;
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

    @GetMapping("/stock/{ticketItemId}")
    public ResultMessage<Map<String, Object>> inspectStock(@PathVariable("ticketItemId") Long ticketItemId) {
        Integer stock = stockReservation.getStock(ticketItemId);
        return ResultUtil.data(Map.of(
                "ticketItemId", ticketItemId,
                "redisStock", stock == null ? -1 : stock,
                "warmed", stock != null));
    }

    @PostMapping("/partitions/ensure")
    public ResultMessage<String> ensurePartitions() {
        log.info("Manual partition roll-forward requested");
        partitionMaintenance.ensureUpcomingPartitions();
        return ResultUtil.data("Monthly partitions ensured");
    }
}
