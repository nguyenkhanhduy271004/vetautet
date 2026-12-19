import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { NotificationListenerService } from './notification-listener.service.js';
import { NotificationQueueService } from './notification-queue.service.js';
import { NotificationRepository } from './notification.repository.js';
import type { OrderEventJob } from './notification.types.js';
import { OrderEventWorker } from './order-event.worker.js';

/**
 * Entry point for the rest of the app. Starts the pipeline in the background so a Postgres outage
 * never blocks the gateway from booting (auth + ordering keep working; only admin notifications
 * pause), and retries until Postgres is reachable.
 */
@Injectable()
export class NotificationService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NotificationService.name);
  private retryTimer: NodeJS.Timeout | null = null;
  private destroyed = false;

  constructor(
    private readonly repository: NotificationRepository,
    private readonly queue: NotificationQueueService,
    private readonly listener: NotificationListenerService,
    private readonly worker: OrderEventWorker,
  ) {}

  onApplicationBootstrap() {
    void this.boot();
  }

  onModuleDestroy() {
    this.destroyed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }

  private async boot(attempt = 0): Promise<void> {
    try {
      await this.repository.ensureSchema();
      if (!this.queue.ready) {
        await this.queue.start();
        await this.queue.workOrderEvents((job) => this.worker.handle(job));
      }
      await this.listener.start();
      this.logger.log('Admin notification pipeline is up');
    } catch (err) {
      if (this.destroyed) return;
      const delay = Math.min(30_000, 2_000 * 2 ** attempt);
      this.logger.error(`Notification pipeline failed to start (${(err as Error).message}); retry in ${delay}ms`);
      this.retryTimer = setTimeout(() => void this.boot(attempt + 1), delay);
    }
  }

  /**
   * Fire-and-forget from request handlers: the order already succeeded, so a queue hiccup must
   * not turn into an HTTP error for the customer.
   */
  publishOrderEvent(event: Omit<OrderEventJob, 'occurredAt'>): void {
    this.queue
      .enqueueOrderEvent({ ...event, occurredAt: new Date().toISOString() })
      .catch((err: Error) => this.logger.error(`Enqueue ${event.type} ${event.orderNumber} failed: ${err.message}`));
  }
}
