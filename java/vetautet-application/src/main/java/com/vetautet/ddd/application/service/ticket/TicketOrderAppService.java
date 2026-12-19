package com.vetautet.ddd.application.service.ticket;

public interface TicketOrderAppService {

    boolean decreaseStockLevel1(Long ticketId, int quantity);
    boolean decreaseStockLevel2(Long ticketId, int quantity);
    boolean decreaseStockLevel3Cas(Long ticketId, int quantity);
}
