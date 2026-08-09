package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.application.service.ticket.TicketOrderAppService;
import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/ticket")
@Slf4j
public class TicketDetailController {

    // CALL Service Application
    @Autowired
    private TicketDetailAppService ticketDetailAppService;

    @Autowired
    private TicketOrderAppService ticketOrderAppService;

    private static final int DEFAULT_ORDER_QUANTITY = 1;

    @GetMapping("/{ticketId}/detail/{detailId}")
    public ResultMessage<TicketDetailDTO> getTicketDetail(
            @PathVariable("ticketId") Long ticketId,
            @PathVariable("detailId") Long detailId,
            @RequestParam(name = "version", required = false) Long version
    ) {
        log.info("MEMBER TIPS GO");
        log.info(" ticketId:{}, detailId:{}", ticketId, detailId);
        return ResultUtil.data(ticketDetailAppService.getTicketDetailById(detailId, version));
    }

    @GetMapping("/{ticketId}/detail/{detailId}/order")
    public ResultMessage<Boolean> orderTicket(
            @PathVariable("ticketId") Long ticketId,
            @PathVariable("detailId") Long detailId
    ) {
        log.info("Order ticket");
        return ResultUtil.data(ticketOrderAppService.decreaseStockLevel1(detailId, DEFAULT_ORDER_QUANTITY));
    }
}
