package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.model.order.OrderDetailDTO;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * The saga-driven booking API, mounted separately from the original {@code /order} and
 * {@code /ticket} endpoints, which are untouched.
 */
@RestController
@RequestMapping("/api/orders")
@Slf4j
public class OrderController {

    private final OrderAppService orderAppService;

    public OrderController(OrderAppService orderAppService) {
        this.orderAppService = orderAppService;
    }

    /**
     * Returns once the seat is held and the order recorded - not once the ticket is issued. The
     * client then polls {@code GET /api/orders/{orderNumber}} until COMPLETED or CANCELLED, and
     * must send the same {@code idempotencyKey} on every retry of the same booking.
     */
    @PostMapping
    public ResultMessage<PlaceOrderResult> placeOrder(@RequestBody PlaceOrderCommand command) {
        log.info("Place order request - user={} item={} qty={}",
                command.getUserId(), command.getTicketItemId(), command.getQuantity());
        return ResultUtil.data(orderAppService.placeOrder(command));
    }

    @GetMapping("/{orderNumber}")
    public ResultMessage<OrderDetailDTO> getOrder(@PathVariable("orderNumber") String orderNumber) {
        log.debug("Fetching order {}", orderNumber);
        return ResultUtil.data(orderAppService.getOrder(orderNumber));
    }

    /** {@code months} is capped because each extra month is another physical table to scan. */
    @GetMapping("/user/{userId}")
    public ResultMessage<List<OrderDetailDTO>> getOrdersOfUser(
            @PathVariable("userId") Long userId,
            @RequestParam(name = "months", defaultValue = "3") int months,
            @RequestParam(name = "limit", defaultValue = "20") int limit) {
        log.debug("Fetching orders for user {} - months={} limit={}", userId, months, limit);
        return ResultUtil.data(orderAppService.getOrdersOfUser(userId, Math.min(months, 12), Math.min(limit, 100)));
    }
}
