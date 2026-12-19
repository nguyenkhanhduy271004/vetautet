package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.service.ticket.TicketOrderAppService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// Path and GET verb are kept as-is because Aggregate Report.jmx calls them.
@RestController
@RequestMapping("/order")
@Slf4j
public class StockBenchmarkController {

    @Autowired
    private TicketOrderAppService ticketOrderAppService;

    @GetMapping("/{ticketId}/{quantity}/order")
    public boolean orderTicketByLevel(
            @PathVariable("ticketId") Long ticketId,
            @PathVariable("quantity") int quantity) {
        return ticketOrderAppService.decreaseStockLevel1(ticketId, quantity);
    }

    @GetMapping("/{ticketId}/{quantity}/cas")
    public boolean orderTicketByLevel3(
            @PathVariable("ticketId") Long ticketId,
            @PathVariable("quantity") int quantity
    ) {
        log.info("Controller:->orderTicketByLevel3 | {}, {}", ticketId, quantity);
        return ticketOrderAppService.decreaseStockLevel3Cas(ticketId, quantity);
    }
}
