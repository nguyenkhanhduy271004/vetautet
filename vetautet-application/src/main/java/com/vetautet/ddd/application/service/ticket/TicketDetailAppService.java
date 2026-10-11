package com.vetautet.ddd.application.service.ticket;

import com.vetautet.ddd.application.model.TicketDetailDTO;

import java.util.List;

public interface TicketDetailAppService {

    TicketDetailDTO getTicketDetailById(Long ticketId, Long version);

    /** Ticket classes currently on sale, with live Redis stock where the warm-up has run. */
    List<TicketDetailDTO> listTickets();
}

