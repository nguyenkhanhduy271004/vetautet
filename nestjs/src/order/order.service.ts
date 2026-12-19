import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { PlaceOrderRequestWire, PlaceOrderResponseWire } from '../grpc/interfaces/order.interface.js';
import type { Locale } from '../i18n/i18n.constants.js';
import { I18nService } from '../i18n/i18n.service.js';
import { AdminNotificationType } from '../notification/notification.constants.js';
import { NotificationService } from '../notification/notification.service.js';
import { PayOrderDto } from './dto/pay-order.dto.js';
import { PlaceOrderDto } from './dto/place-order.dto.js';

/**
 * Order use cases of the gateway: forwards to the Java order service with the caller's verified
 * identity, tells admins about accepted orders, and localizes Java's business-failure messages.
 * Controllers stay HTTP-only (routing, guards, DTO validation).
 */
@Injectable()
export class OrderService {
  constructor(
    private readonly javaOrderClient: JavaOrderClientService,
    private readonly notifications: NotificationService,
    private readonly i18n: I18nService,
  ) {}

  async placeOrder(user: AuthenticatedUser, dto: PlaceOrderDto, locale: Locale): Promise<PlaceOrderResponseWire> {
    const result = await this.javaOrderClient.placeOrder(this.toPlaceOrderRequest(user.sub, dto));
    if (result.accepted && result.orderNumber) {
      this.notifications.publishOrderEvent({
        type: AdminNotificationType.ORDER_PLACED,
        orderNumber: result.orderNumber,
        userId: user.sub,
        username: user.username,
        quantity: dto.quantity,
        paymentMethod: dto.paymentMethod,
      });
    }
    return this.localizeResult(result, locale);
  }

  async payOrder(
    user: AuthenticatedUser,
    orderNumber: string,
    dto: PayOrderDto,
    locale: Locale,
  ): Promise<PlaceOrderResponseWire> {
    const result = await this.javaOrderClient.payOrder({
      orderNumber,
      userId: user.sub,
      paymentMethod: dto.paymentMethod,
    });
    if (result.accepted) {
      this.notifications.publishOrderEvent({
        type: AdminNotificationType.ORDER_PAYMENT_SUBMITTED,
        orderNumber,
        userId: user.sub,
        username: user.username,
        paymentMethod: dto.paymentMethod,
      });
    }
    return this.localizeResult(result, locale);
  }

  /** Owners see their own orders; admins see every order. */
  async getOrder(user: AuthenticatedUser, orderNumber: string) {
    const order = await this.javaOrderClient.getOrder(orderNumber);
    if (user.role !== Role.ADMIN && order.userId !== user.sub) {
      throw new ForbiddenException('order.forbidden');
    }
    return order;
  }

  listOrdersOf(userId: number, months = 3, limit = 20) {
    return this.javaOrderClient.listUserOrders(userId, months, limit);
  }

  private toPlaceOrderRequest(userId: number, dto: PlaceOrderDto): PlaceOrderRequestWire {
    return {
      userId,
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
    };
  }

  /** Java reports business failures as accepted=false + failureCode; translate those for the client. */
  private localizeResult(result: PlaceOrderResponseWire, locale: Locale): PlaceOrderResponseWire {
    const key = `order.failure.${result.failureCode}`;
    if (result.accepted || !result.failureCode || !this.i18n.has(key)) return result;
    return { ...result, message: this.i18n.t(key, locale) };
  }
}
