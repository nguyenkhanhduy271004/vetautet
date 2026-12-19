import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'pg-boss';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { NotificationLocalizer } from './notification.localizer.js';
import { NotificationRepository } from './notification.repository.js';
import type { OrderEventJob } from './notification.types.js';

/** Order placement is an async saga in java: the order row may not be readable on the first try. */
const ENRICH_ATTEMPTS = 3;

/**
 * pg-boss handler: turns an order event into a stored admin notification. The INSERT trigger then
 * NOTIFYs every instance, which pushes it down the SSE streams. Throwing here makes pg-boss retry
 * with backoff; after retryLimit the job moves to the dead-letter queue.
 */
@Injectable()
export class OrderEventWorker {
  private readonly logger = new Logger(OrderEventWorker.name);

  constructor(
    private readonly repository: NotificationRepository,
    private readonly javaOrderClient: JavaOrderClientService,
    private readonly localizer: NotificationLocalizer,
  ) {}

  async handle(job: Job<OrderEventJob>): Promise<void> {
    const event = job.data;
    const order = await this.loadOrder(event.orderNumber, job.retryCount);

    const quantity = order?.quantity ?? event.quantity;
    const totalAmount = order?.totalAmount ? Number(order.totalAmount) : undefined;
    const paymentMethod = order?.paymentMethod || event.paymentMethod;
    const data = {
      orderNumber: event.orderNumber,
      userId: event.userId,
      username: event.username,
      quantity,
      totalAmount,
      paymentMethod,
      orderStatus: order?.status,
      occurredAt: event.occurredAt,
    };

    const created = await this.repository.create({
      eventKey: `${event.type}:${event.orderNumber}`,
      type: event.type,
      // Stored text is the Vietnamese fallback; readers get it re-rendered in their own language.
      ...this.localizer.render(event.type, data, 'vi'),
      data,
    });
    this.logger.log(
      created
        ? `Notification #${created.id} ${event.type} ${event.orderNumber}`
        : `Duplicate ${event.type} ${event.orderNumber} ignored`,
    );
  }

  private async loadOrder(orderNumber: string, retryCount: number) {
    try {
      return await this.javaOrderClient.getOrder(orderNumber);
    } catch (err) {
      if (retryCount + 1 < ENRICH_ATTEMPTS) {
        // Let pg-boss back off and try again - the saga has probably not persisted the order yet.
        throw new Error(`Order ${orderNumber} not readable yet: ${(err as Error).message}`);
      }
      this.logger.warn(`Giving up enriching ${orderNumber}, notifying with request data only`);
      return null;
    }
  }
}
