package com.vetautet.ddd.application.mapper;

import com.vetautet.ddd.application.model.TicketDetailDTO;
import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Component;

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
}
