import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { isEmail } from 'class-validator';
import type { Job } from 'pg-boss';
import { AuthClientService } from '../grpc/auth-client.service.js';
import type { OrderDetailWire } from '../grpc/interfaces/order.interface.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { AppException } from '../i18n/app.exception.js';
import { CUSTOMER_RETURN, TRIP_CANCELLED } from '../notification/notification.constants.js';
import { eventKey, type OrderEvent } from '../notification/notification.types.js';
import { PaymentLinksService } from '../order/payment-links.service.js';
import { TicketCodeService } from '../ticket/ticket-code.service.js';
import { CustomerEmailRepository } from './customer-email.repository.js';
import { cancellationEmail, reminderEmail, returnedTicketsEmail, ticketEmail, type EmailContext } from './customer-email.template.js';
import { MailSenderService } from './mail-sender.service.js';

/** pg-boss handler: mails the tickets of a completed order, and tells the customer what happens to them later. */
@Injectable()
export class CustomerEmailWorker {
  private readonly logger = new Logger(CustomerEmailWorker.name);

  constructor(
    private readonly mail: MailSenderService,
    private readonly codes: TicketCodeService,
    private readonly orders: JavaOrderClientService,
    private readonly users: AuthClientService,
    private readonly links: PaymentLinksService,
    private readonly sent: CustomerEmailRepository,
  ) {
    if (mail.enabled && !codes.enabled) this.logger.error('TICKET_QR_SECRET is not set: customers get no email');
  }

  /** Only then are jobs worth queueing. */
  get enabled(): boolean {
    return this.mail.enabled && this.codes.enabled;
  }

  /** Throwing makes pg-boss retry, so a mail server that is down only delays the mail. */
  async handle(job: Job<OrderEvent>): Promise<void> {
    const { type, orderNumber } = job.data;
    const order = await this.orders.getOrder(orderNumber);
    if ((type === 'ORDER_COMPLETED' || type === 'ORDER_DEPARTING') && order.status !== 'COMPLETED') {
      this.logger.log(`Order ${orderNumber} is ${order.status} by now - no ${type} email`);
      return;
    }
    const to = await this.recipientOf(order);
    if (!to) {
      this.logger.warn(`Order ${orderNumber} has no email address - no ${type} email`);
      return;
    }

    const [ticket, { stations }] = await Promise.all([this.orders.getTicket(order.ticketItemId), this.orders.listStations()]);
    const context = {
      order,
      ticketName: ticket.name,
      stations: new Map((stations ?? []).map((s) => [s.code, s.name])),
      orderUrl: this.links.orderUrl(orderNumber),
    };
    const mail = await this.mailFor(job.data, context);
    const isNew = await this.sent.sendOnce(eventKey(job.data), () => this.mail.send(to, mail));
    this.logger.log(isNew ? `Sent the ${type} email of ${orderNumber}` : `The ${type} email of ${orderNumber} was sent before`);
  }

  private mailFor(event: OrderEvent, context: EmailContext) {
    const codeOf = (passenger: number) => this.codes.issue(event.orderNumber, passenger);
    switch (event.type) {
      case 'ORDER_COMPLETED':
        return ticketEmail(context, codeOf);
      case 'ORDER_DEPARTING':
        return reminderEmail(context, codeOf);
      case 'ORDER_TICKETS_RETURNED':
        return returnedTicketsEmail(context, event.quantity ?? 1, event.totalAmount ?? '0');
      default:
        return cancellationEmail(context, event.reason === CUSTOMER_RETURN ? 'customer' : event.reason === TRIP_CANCELLED ? 'trip' : 'failed');
    }
  }

  /** The contact given for the order may be a phone number; the account's address is the fallback. */
  private async recipientOf(order: OrderDetailWire): Promise<string | null> {
    if (isEmail(order.recipientContact)) return order.recipientContact;
    try {
      return (await this.users.getAccount(order.userId)).email;
    } catch (err) {
      if (err instanceof AppException && err.getStatus() === HttpStatus.NOT_FOUND) return null; // account deleted
      throw err;
    }
  }
}
