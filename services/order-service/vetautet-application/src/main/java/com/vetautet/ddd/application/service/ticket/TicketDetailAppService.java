package com.vetautet.ddd.application.service.ticket;

import com.vetautet.ddd.application.model.TicketDetailDTO;

import java.util.List;

public interface TicketDetailAppService {

    TicketDetailDTO getTicketDetailById(Long ticketId, Long version);

    List<TicketDetailDTO> listTickets();
}

