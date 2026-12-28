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
import com.vetautet.ddd.domain.port.StockReservationPort;

import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.List;

@Service
@Slf4j
public class TicketDetailAppServiceImpl implements TicketDetailAppService {

    @Autowired
    private TicketDetailDomainService ticketDetailDomainService;

    @Autowired
    private TicketDetailCacheService ticketDetailCacheService;

    @Autowired
    private TicketDetailMapper ticketDetailMapper;

    @Autowired
    private StockReservationPort stockReservation;

    @Override
    public TicketDetailDTO getTicketDetailById(Long ticketId, Long version) {
        log.info("Implement Application : {}", ticketId);
        TicketDetailCache ticketDetail = ticketDetailCacheService.getTicketDetail(ticketId, version);
        TicketDetailDTO dto = ticketDetailMapper.mapperToTicketDetailDTO(ticketDetail);
        if (dto == null) {
            return null;
        }
        // The cached stock is only as fresh as the cache entry; the live count is one Redis read away.
        Integer liveStock = stockReservation.getStock(ticketId);
        if (liveStock != null) {
            dto.setStockAvailable(liveStock);
        }
        return dto;
    }

    @Override
    public List<TicketDetailDTO> listTickets() {
        List<TicketDetail> items = ticketDetailDomainService.findSellableItems();
        List<TicketDetailDTO> result = new ArrayList<>(items.size());
        for (TicketDetail item : items) {
            Integer liveStock = stockReservation.getStock(item.getId());
            result.add(ticketDetailMapper.mapperToTicketDetailDTO(item, liveStock));
        }
        return result;
    }

}
