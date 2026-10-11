package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Browse API: what's on sale, before the customer has a {@code ticketItemId} to order. Mounted
 * separately from the legacy {@code /ticket} endpoint, which stays untouched.
 */
@RestController
@RequestMapping("/api/tickets")
@Slf4j
public class TicketCatalogController {

    private final TicketDetailAppService ticketDetailAppService;

    public TicketCatalogController(TicketDetailAppService ticketDetailAppService) {
        this.ticketDetailAppService = ticketDetailAppService;
    }

    /** Ticket classes currently on sale, with live Redis stock where the warm-up has run. */
    @GetMapping
    public ResultMessage<List<TicketDetailDTO>> listTickets() {
        return ResultUtil.data(ticketDetailAppService.listTickets());
    }

    @GetMapping("/{ticketId}")
    public ResultMessage<TicketDetailDTO> getTicket(
            @PathVariable("ticketId") Long ticketId,
            @RequestParam(name = "version", required = false) Long version) {
        log.debug("Fetching ticket {}", ticketId);
        return ResultUtil.data(ticketDetailAppService.getTicketDetailById(ticketId, version));
    }
}
