import { Metadata } from '@grpc/grpc-js';
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { JAVA_ORDER_PACKAGE } from './grpc-client.providers.js';
import type {
  OrderServiceClient,
  PayOrderRequestWire,
  PlaceOrderRequestWire,
  SearchTripsRequestWire,
} from './interfaces/order.interface.js';

// Typed wrapper around the raw gRPC stub: everything the Nest gateway needs from the Java order
// service lives behind these methods, so controllers never touch rxjs/Metadata directly.
@Injectable()
export class JavaOrderClientService implements OnModuleInit {
  private orderService: OrderServiceClient;

  constructor(
    @Inject(JAVA_ORDER_PACKAGE) private readonly client: ClientGrpc,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    this.orderService = this.client.getService<OrderServiceClient>('OrderService');
  }

  placeOrder(input: PlaceOrderRequestWire) {
    return firstValueFrom(this.orderService.placeOrder(input));
  }

  payOrder(input: PayOrderRequestWire) {
    return firstValueFrom(this.orderService.payOrder(input));
  }

  getOrder(orderNumber: string) {
    return firstValueFrom(this.orderService.getOrder({ orderNumber }));
  }

  listUserOrders(userId: number, months: number, limit: number) {
    return firstValueFrom(this.orderService.listUserOrders({ userId, months, limit }));
  }

  listTickets() {
    return firstValueFrom(this.orderService.listTickets({}));
  }

  getTicket(ticketId: number, version?: number) {
    return firstValueFrom(this.orderService.getTicket({ ticketId, version: version ?? 0 }));
  }

  adminGetSaga(orderNumber: string) {
    return firstValueFrom(this.orderService.adminGetSaga({ orderNumber }, this.adminMetadata()));
  }

  adminGetStock(ticketItemId: number) {
    return firstValueFrom(this.orderService.adminGetStock({ ticketItemId }, this.adminMetadata()));
  }

  adminEnsurePartitions() {
    return firstValueFrom(this.orderService.adminEnsurePartitions({}, this.adminMetadata()));
  }

  listStations() {
    return firstValueFrom(this.orderService.listStations({}));
  }

  searchTrips(params: SearchTripsRequestWire) {
    return firstValueFrom(this.orderService.searchTrips(params));
  }

  getTrip(tripId: number) {
    return firstValueFrom(this.orderService.getTrip({ tripId }));
  }

  getPriceCalendar(originCode: string, destinationCode: string, month: string) {
    return firstValueFrom(this.orderService.getPriceCalendar({ originCode, destinationCode, month }));
  }

  getSeatMap(ticketItemId: number) {
    return firstValueFrom(this.orderService.getSeatMap({ ticketItemId }));
  }

  private adminMetadata(): Metadata {
    const metadata = new Metadata();
    metadata.set('x-admin-token', this.configService.get<string>('VETAUTET_ADMIN_TOKEN', ''));
    return metadata;
  }
}
