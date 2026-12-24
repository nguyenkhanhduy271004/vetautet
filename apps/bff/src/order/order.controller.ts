import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/decorators/public.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import type { Locale } from '../i18n/i18n.constants.js';
import { Lang } from '../i18n/lang.decorator.js';
import { MyOrdersQueryDto } from './dto/catalog-query.dto.js';
import { PayOrderDto } from './dto/pay-order.dto.js';
import { PlaceOrderDto } from './dto/place-order.dto.js';
import { OrderService } from './order.service.js';
import { PaymentLinksService } from './payment-links.service.js';

/** Authenticated order endpoints; all business rules live in OrderService. */
@Controller()
export class OrderController {
  constructor(
    private readonly orders: OrderService,
    private readonly links: PaymentLinksService,
  ) {}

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
    @Req() request: Request,
  ) {
    return this.orders.payOrder(user, orderNumber, dto, locale, {
      clientIp: toIpv4(request.ip),
      callbackBaseUrl: this.links.callbackBaseUrl(request),
      returnUrl: this.links.checkReturnUrl(dto.returnUrl),
    });
  }

  /** Methods the web and the app show as "not available yet". */
  @Public()
  @Get('payments/methods')
  paymentMethods() {
    return { disabled: this.orders.disabledPaymentMethods };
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

/** "::ffff:1.2.3.4" -> "1.2.3.4"; "::1" is shorter than the 7 characters VNPAY accepts. */
function toIpv4(ip = ''): string {
  const address = ip.replace(/^::ffff:/, '');
  return address.length < 7 ? '127.0.0.1' : address;
}
