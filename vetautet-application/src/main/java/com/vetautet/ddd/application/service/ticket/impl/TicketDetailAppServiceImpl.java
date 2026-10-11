package com.vetautet.ddd.application.service.ticket.impl;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.vetautet.ddd.application.mapper.TicketDetailMapper;
import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.application.service.ticket.TicketDetailAppService;
import com.vetautet.ddd.application.service.ticket.cache.TicketDetailCacheService;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import com.vetautet.ddd.infrastructure.cache.redis.StockRedisRepository;

import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.List;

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

    @Autowired
    private StockRedisRepository stockRedisRepository;

    @Override
    public TicketDetailDTO getTicketDetailById(Long ticketId, Long version) {
        log.info("Implement Application : {}", ticketId);
        TicketDetailCache ticketDetail = ticketDetailCacheService.getTicketDetail(ticketId, version);
        return ticketDetailMapper.mapperToTicketDetailDTO(ticketDetail);
    }

    @Override
    public List<TicketDetailDTO> listTickets() {
        List<TicketDetail> items = ticketDetailDomainService.findSellableItems();
        List<TicketDetailDTO> result = new ArrayList<>(items.size());
        for (TicketDetail item : items) {
            Integer liveStock = stockRedisRepository.getStock(item.getId());
            result.add(ticketDetailMapper.mapperToTicketDetailDTO(item, liveStock));
        }
        return result;
    }

}
