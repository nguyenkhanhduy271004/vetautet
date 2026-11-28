import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { PayOrderDto } from './dto/pay-order.dto.js';
import { PlaceOrderDto } from './dto/place-order.dto.js';

@Controller()
export class OrderController {
  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  @Public()
  @Get('tickets')
  listTickets() {
    return this.javaOrderClient.listTickets();
  }

  @Public()
  @Get('tickets/:id')
  getTicket(@Param('id', ParseIntPipe) id: number, @Query('version') version?: string) {
    return this.javaOrderClient.getTicket(id, version ? Number(version) : undefined);
  }

  @Public()
  @Get('tickets/:id/seats')
  getSeatMap(@Param('id', ParseIntPipe) id: number) {
    return this.javaOrderClient.getSeatMap(id);
  }

  @Post('orders')
  placeOrder(@CurrentUser() user: AuthenticatedUser, @Body() dto: PlaceOrderDto) {
    return this.javaOrderClient.placeOrder({
      userId: user.sub,
      ticketItemId: dto.ticketItemId,
      quantity: dto.quantity,
      idempotencyKey: dto.idempotencyKey,
      paymentMethod: dto.paymentMethod,
      deliveryMethod: dto.deliveryMethod,
      recipientName: dto.recipientName,
      recipientContact: dto.recipientContact,
      terminalId: dto.terminalId ?? '',
      orderNotes: dto.orderNotes ?? '',
      passengers: dto.passengers.map((passenger) => ({
        passengerName: passenger.passengerName,
        passengerId: passenger.passengerId,
        departureStation: passenger.departureStation ?? '',
        arrivalStation: passenger.arrivalStation ?? '',
        departureTime: passenger.departureTime ?? '',
        seatClass: passenger.seatClass ?? '',
        seatNumber: passenger.seatNumber ?? '',
      })),
    });
  }

  @Post('orders/:orderNumber/pay')
  payOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
    @Body() dto: PayOrderDto,
  ) {
    return this.javaOrderClient.payOrder({
      orderNumber,
      userId: user.sub,
      paymentMethod: dto.paymentMethod,
    });
  }

  @Get('orders/:orderNumber')
  async getOrder(@CurrentUser() user: AuthenticatedUser, @Param('orderNumber') orderNumber: string) {
    const order = await this.javaOrderClient.getOrder(orderNumber);
    if (user.role !== Role.ADMIN && order.userId !== user.sub) {
      throw new ForbiddenException('You do not have access to this order');
    }
    return order;
  }

  @Get('users/me/orders')
  listMyOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('months') months?: string,
    @Query('limit') limit?: string,
  ) {
    return this.javaOrderClient.listUserOrders(user.sub, months ? Number(months) : 3, limit ? Number(limit) : 20);
  }

  @Roles(Role.ADMIN)
  @Get('admin/saga/:orderNumber')
  adminGetSaga(@Param('orderNumber') orderNumber: string) {
    return this.javaOrderClient.adminGetSaga(orderNumber);
  }

  @Roles(Role.ADMIN)
  @Get('admin/saga/stock/:ticketItemId')
  adminGetStock(@Param('ticketItemId', ParseIntPipe) ticketItemId: number) {
    return this.javaOrderClient.adminGetStock(ticketItemId);
  }

  @Roles(Role.ADMIN)
  @Post('admin/saga/partitions/ensure')
  adminEnsurePartitions() {
    return this.javaOrderClient.adminEnsurePartitions();
  }

  @Public()
  @Get('stations')
  listStations() {
    return this.javaOrderClient.listStations();
  }

  @Public()
  @Get('trips/search')
  searchTrips(
    @Query('origin') origin?: string,
    @Query('destination') destination?: string,
    @Query('date') date?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('seatClass') seatClass?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('timeOfDay') timeOfDay?: string,
    @Query('sort') sort?: string,
  ) {
    return this.javaOrderClient.searchTrips({
      originCode: origin ?? '',
      destinationCode: destination ?? '',
      date: date ?? '',
      page: Number(page) || 1,
      limit: Number(limit) || 10,
      seatClass: seatClass ?? '',
      minPrice: Number(minPrice) || 0,
      maxPrice: Number(maxPrice) || 0,
      timeOfDay: timeOfDay ?? '',
      sort: sort ?? '',
    });
  }

  @Public()
  @Get('trips/search/price-calendar')
  getPriceCalendar(
    @Query('origin') origin?: string,
    @Query('destination') destination?: string,
    @Query('month') month?: string,
  ) {
    return this.javaOrderClient.getPriceCalendar(origin ?? '', destination ?? '', month ?? '');
  }
}
