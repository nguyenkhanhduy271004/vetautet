package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.model.order.SeatMapEntryDTO;

import java.util.List;

public interface OrderAppService {

    PlaceOrderResult placeOrder(PlaceOrderCommand command);

    PlaceOrderResult payOrder(String orderNumber, PayOrderCommand command);

    OrderDetailDTO getOrder(String orderNumber);

    List<OrderDetailDTO> getOrdersOfUser(Long userId, int months, int limit);

    List<SeatMapEntryDTO> getSeatMap(Long ticketItemId);
}
