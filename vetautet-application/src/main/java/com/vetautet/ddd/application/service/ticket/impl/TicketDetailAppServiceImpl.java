package com.vetautet.ddd.application.service.ticket.impl;

import com.vetautet.ddd.application.mapper.TicketDetailMapper;
import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.application.service.ticket.cache.TicketDetailCacheService;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class TicketDetailAppServiceImpl implements TicketDetailAppService {

    // CALL Service Domain Module
    @Autowired
    private TicketDetailDomainService ticketDetailDomainService;

    // CALL CACHE
    @Autowired
    private TicketDetailCacheService ticketDetailCacheService;

    @Autowired
    private TicketDetailMapper ticketDetailMapper;

    @Override
    public TicketDetailDTO getTicketDetailById(Long ticketId, Long version) {
        log.info("Implement Application : {}", ticketId);
        TicketDetailCache ticketDetail = ticketDetailCacheService.getTicketDetail(ticketId, version);
        return ticketDetailMapper.mapperToTicketDetailDTO(ticketDetail);
    }

}
