package com.vetautet.ddd.application.service.ticket;

import com.vetautet.ddd.application.model.TicketDetailDTO;

public interface TicketDetailAppService {

    TicketDetailDTO getTicketDetailById(Long ticketId, Long version); // should convert to TickDetailDTO by Application Module
}

