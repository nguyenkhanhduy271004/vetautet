package com.vetautet.ddd.application.mapper;

import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Component;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.model.entity.TicketDetail;

@Component
public class TicketDetailMapper {

    public TicketDetailDTO mapperToTicketDetailDTO(TicketDetailCache ticketDetail) {
        if (ticketDetail == null || ticketDetail.getTicketDetail() == null) {
            return null;
        }
        TicketDetailDTO ticketDetailDTO = new TicketDetailDTO();
        BeanUtils.copyProperties(ticketDetail.getTicketDetail(), ticketDetailDTO);
        ticketDetailDTO.setVersion(ticketDetail.getVersion());
        return ticketDetailDTO;
    }

    /**
     * For catalog listing, not the single-item cache path - {@code liveStock} overrides the
     * (possibly stale) DB value with what Redis is actually gating purchases against, when the
     * warm-up job has already populated it.
     */
    public TicketDetailDTO mapperToTicketDetailDTO(TicketDetail ticketDetail, Integer liveStock) {
        if (ticketDetail == null) {
            return null;
        }
        TicketDetailDTO ticketDetailDTO = new TicketDetailDTO();
        BeanUtils.copyProperties(ticketDetail, ticketDetailDTO);
        if (liveStock != null) {
            ticketDetailDTO.setStockAvailable(liveStock);
        }
        return ticketDetailDTO;
    }
}
