package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.model.order.PayOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderCommand;
import com.vetautet.ddd.application.model.order.PlaceOrderResult;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@Slf4j
public class OrderController {

    private final OrderAppService orderAppService;

    public OrderController(OrderAppService orderAppService) {
        this.orderAppService = orderAppService;
    }

    // Client must resend the same idempotencyKey on retry, then call /pay before paymentDeadline or the order expires.
    @PostMapping("/api/orders")
    public ResultMessage<PlaceOrderResult> placeOrder(@RequestBody PlaceOrderCommand command) {
        log.info("Place order request - user={} item={} qty={}",
                command.getUserId(), command.getTicketItemId(), command.getQuantity());
        return ResultUtil.data(orderAppService.placeOrder(command));
    }

    @PostMapping("/api/orders/{orderNumber}/pay")
    public ResultMessage<PlaceOrderResult> payOrder(@PathVariable("orderNumber") String orderNumber,
                                                    @RequestBody PayOrderCommand command) {
        log.info("Pay order request - order={} user={}", orderNumber, command.getUserId());
        return ResultUtil.data(orderAppService.payOrder(orderNumber, command));
    }

    @GetMapping("/api/orders/{orderNumber}")
    public ResultMessage<OrderDetailDTO> getOrder(@PathVariable("orderNumber") String orderNumber) {
        log.debug("Fetching order {}", orderNumber);
        return ResultUtil.data(orderAppService.getOrder(orderNumber));
    }

    // months is capped: each month is another physical table to scan.
    @GetMapping("/api/users/{userId}/orders")
    public ResultMessage<List<OrderDetailDTO>> listOrdersOfUser(
            @PathVariable("userId") Long userId,
            @RequestParam(name = "months", defaultValue = "3") int months,
            @RequestParam(name = "limit", defaultValue = "20") int limit) {
        log.debug("Fetching orders for user {} - months={} limit={}", userId, months, limit);
        return ResultUtil.data(orderAppService.getOrdersOfUser(userId, Math.min(months, 12), Math.min(limit, 100)));
    }
}
