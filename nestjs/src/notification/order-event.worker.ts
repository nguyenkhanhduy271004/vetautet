import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Job } from 'pg-boss';
import { UserService } from '../user/user.service.js';
import { NotificationLocalizer } from './notification.localizer.js';
import { NotificationRepository } from './notification.repository.js';
import type { OrderEventJob } from './notification.types.js';

/**
 * pg-boss handler: turns an order event into a stored admin notification. The INSERT trigger then
 * NOTIFYs every instance, which pushes it down the SSE streams. Throwing here makes pg-boss retry
 * with backoff; after retryLimit the job moves to the dead-letter queue.
 *
 * The event comes from Java with the order's own figures, so the only lookup left is the username
 * (users live in this service's auth DB, not in Java).
 */
@Injectable()
export class OrderEventWorker {
  private readonly logger = new Logger(OrderEventWorker.name);

  constructor(
    private readonly repository: NotificationRepository,
    private readonly users: UserService,
    private readonly localizer: NotificationLocalizer,
  ) {}

  async handle(job: Job<OrderEventJob>): Promise<void> {
    const event = job.data;
    const totalAmount = event.totalAmount != null ? Number(event.totalAmount) : undefined;
    const data = {
      orderNumber: event.orderNumber,
      userId: event.userId,
      username: await this.usernameOf(event.userId),
      quantity: event.quantity,
      totalAmount: Number.isFinite(totalAmount) ? totalAmount : undefined,
      paymentMethod: event.paymentMethod ?? undefined,
      reason: event.reason ?? undefined,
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

  /** A deleted user still gets a readable notification; a DB error throws so pg-boss retries. */
  private async usernameOf(userId: number): Promise<string> {
    try {
      return (await this.users.findById(userId)).username;
    } catch (err) {
      if (err instanceof NotFoundException) return `#${userId}`;
      throw err;
    }
  }
}
