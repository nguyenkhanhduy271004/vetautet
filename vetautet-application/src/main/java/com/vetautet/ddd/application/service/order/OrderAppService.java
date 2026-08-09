package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;

import java.util.List;

/** Entry point of the booking use case. */
public interface OrderAppService {

    /**
     * Place an order.
     *
     * <p>Returns as soon as stock is reserved and the order is recorded; payment, stock settlement
     * and ticket issuance run afterwards through the saga.
     */
    PlaceOrderResult placeOrder(PlaceOrderCommand command);

    OrderDetailDTO getOrder(String orderNumber);

    List<OrderDetailDTO> getOrdersOfUser(Long userId, int months, int limit);
}
