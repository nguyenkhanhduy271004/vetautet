import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { status as GrpcStatus } from '@grpc/grpc-js';
import { seatsAvailableEmail } from '../customer-email/customer-email.template.js';
import { MailSenderService } from '../customer-email/mail-sender.service.js';
import { AuthClientService } from '../grpc/auth-client.service.js';
import type { TripSearchResultWire } from '../grpc/interfaces/order.interface.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { PaymentLinksService } from '../order/payment-links.service.js';
import { SeatWatchRepository, type SeatWatch } from './seat-watch.repository.js';

const MAX_PER_USER = 10;
/** As long as an unpaid order holds its seats: by then whoever was told has booked or passed. */
const HEAD_START_MINUTES = 15;

/** "Tell me when seats free up": seats of expired, returned and exchanged tickets go back on sale at any time. */
@Injectable()
export class SeatWatchService {
  private readonly logger = new Logger(SeatWatchService.name);

  constructor(
    private readonly repository: SeatWatchRepository,
    private readonly orders: JavaOrderClientService,
    private readonly users: AuthClientService,
    private readonly mail: MailSenderService,
    private readonly links: PaymentLinksService,
  ) {}

  list(userId: number) {
    return this.repository.waitingOf(userId);
  }

  async watch(userId: number, tripId: number, ticketItemId: number, quantity: number): Promise<void> {
    if (!this.mail.enabled) throw new ServiceUnavailableException('watch.unavailable');
    if (!(await this.users.getAccount(userId)).email) throw new BadRequestException('watch.no_email');
    const seatClass = (await this.orders.getTrip(tripId)).seatClasses?.find((c) => c.ticketItemId === ticketItemId);
    if (!seatClass) throw new BadRequestException('grpc.not_found');
    if (seatClass.stockAvailable >= quantity) throw new ConflictException('watch.seats_available');
    const mine = await this.repository.waitingOf(userId);
    if (mine.length >= MAX_PER_USER && !mine.some((w) => w.ticketItemId === ticketItemId)) {
      throw new BadRequestException('watch.too_many');
    }
    await this.repository.add({ userId, tripId, ticketItemId, quantity });
  }

  unwatch(userId: number, ticketItemId: number) {
    return this.repository.remove(userId, ticketItemId);
  }

  /** Tells as many people as there are seats for, first come first, instead of everybody at once. */
  async notifyWaiting(): Promise<void> {
    if (!this.mail.enabled) return;
    await this.repository.exclusively(async () => {
      const waiting = await this.repository.waiting();
      if (!waiting.length) return;
      const offered = await this.repository.recentlyOffered(HEAD_START_MINUTES);
      for (const tripId of new Set(waiting.map((w) => w.tripId))) {
        const trip = await this.findTrip(tripId);
        if (!trip || hasLeft(trip.departureTime)) {
          await this.repository.dropTrip(tripId);
          continue;
        }
        for (const seatClass of trip.seatClasses ?? []) {
          let free = seatClass.stockAvailable - (offered.get(seatClass.ticketItemId) ?? 0);
          for (const watch of waiting.filter((w) => w.ticketItemId === seatClass.ticketItemId)) {
            if (watch.quantity > free) continue;
            if (await this.tell(watch, trip, seatClass.seatClass)) free -= watch.quantity;
          }
        }
      }
    });
  }

  private async tell(watch: SeatWatch, trip: TripSearchResultWire, seatClass: string): Promise<boolean> {
    try {
      const { email } = await this.users.getAccount(watch.userId);
      if (!email) return false;
      const route = `${trip.originName} → ${trip.destinationName}`;
      await this.mail.send(email, seatsAvailableEmail({ ...trip, route, seatClass }, this.links.tripUrl(trip.tripId)));
      await this.repository.markNotified(watch.id);
      return true;
    } catch (err) {
      this.logger.error(`Seat watch ${watch.id} not notified, will retry: ${(err as Error).message}`);
      return false;
    }
  }

  /** null = no longer on sale. Any other failure stops this round; the next one tries again. */
  private async findTrip(tripId: number): Promise<TripSearchResultWire | null> {
    try {
      return await this.orders.getTrip(tripId);
    } catch (err) {
      if ((err as { code?: number }).code === GrpcStatus.NOT_FOUND) return null;
      throw err;
    }
  }
}

/** Java sends Vietnam time without a zone. */
function hasLeft(departureTime: string): boolean {
  return new Date(`${departureTime}+07:00`).getTime() <= Date.now();
}
