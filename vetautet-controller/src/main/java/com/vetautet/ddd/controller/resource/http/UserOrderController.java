package com.vetautet.ddd.controller.resource.http;

import com.vetautet.ddd.application.model.order.OrderDetailDTO;
import com.vetautet.ddd.application.service.order.OrderAppService;
import com.vetautet.ddd.controller.resource.model.enums.ResultUtil;
import com.vetautet.ddd.controller.resource.model.vo.ResultMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Orders nested under their owning user - {@code /api/orders/user/{userId}} renamed to this. */
@RestController
@RequestMapping("/api/users/{userId}/orders")
@Slf4j
public class UserOrderController {

    private final OrderAppService orderAppService;

    public UserOrderController(OrderAppService orderAppService) {
        this.orderAppService = orderAppService;
    }

    /** {@code months} is capped because each extra month is another physical table to scan. */
    @GetMapping
    public ResultMessage<List<OrderDetailDTO>> listOrders(
            @PathVariable("userId") Long userId,
            @RequestParam(name = "months", defaultValue = "3") int months,
            @RequestParam(name = "limit", defaultValue = "20") int limit) {
        log.debug("Fetching orders for user {} - months={} limit={}", userId, months, limit);
        return ResultUtil.data(orderAppService.getOrdersOfUser(userId, Math.min(months, 12), Math.min(limit, 100)));
    }
}
