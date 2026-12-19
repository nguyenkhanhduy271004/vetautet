import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import type { Locale } from '../i18n/i18n.constants.js';
import { Lang } from '../i18n/lang.decorator.js';
import { MyOrdersQueryDto } from './dto/catalog-query.dto.js';
import { PayOrderDto } from './dto/pay-order.dto.js';
import { PlaceOrderDto } from './dto/place-order.dto.js';
import { OrderService } from './order.service.js';

/** Authenticated order endpoints; all business rules live in OrderService. */
@Controller()
export class OrderController {
  constructor(private readonly orders: OrderService) {}

  @Post('orders')
  placeOrder(@CurrentUser() user: AuthenticatedUser, @Body() dto: PlaceOrderDto, @Lang() locale: Locale) {
    return this.orders.placeOrder(user, dto, locale);
  }

  @Post('orders/:orderNumber/pay')
  payOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
    @Body() dto: PayOrderDto,
    @Lang() locale: Locale,
  ) {
    return this.orders.payOrder(user, orderNumber, dto, locale);
  }

  @Get('orders/:orderNumber')
  getOrder(@CurrentUser() user: AuthenticatedUser, @Param('orderNumber') orderNumber: string) {
    return this.orders.getOrder(user, orderNumber);
  }

  @Get('users/me/orders')
  listMyOrders(@CurrentUser() user: AuthenticatedUser, @Query() query: MyOrdersQueryDto) {
    return this.orders.listOrdersOf(user.sub, query.months, query.limit);
  }
}
