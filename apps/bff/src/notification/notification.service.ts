import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { CustomerEmailRepository } from '../customer-email/customer-email.repository.js';
import { CustomerEmailWorker } from '../customer-email/customer-email.worker.js';
import { NotificationListenerService } from './notification-listener.service.js';
import { NotificationQueueService } from './notification-queue.service.js';
import { NotificationRepository } from './notification.repository.js';
import { OrderEventWorker } from './order-event.worker.js';
import { OrderEventsConsumer } from './order-events.consumer.js';

/**
 * Starts the admin notification pipeline in the background so a Postgres or Kafka outage never
 * blocks the gateway from booting (auth + ordering keep working; only admin notifications pause):
 *
 *   Kafka vetautet.order.events -> pg-boss job -> admin_notification row -> pg_notify -> SSE
 *                               -> pg-boss job -> email to the customer (tickets, cancellations)
 *
 * Each stage retries on its own until its dependency is reachable.
 */
@Injectable()
export class NotificationService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NotificationService.name);
  private retryTimer: NodeJS.Timeout | null = null;
  private consumerRetryTimer: NodeJS.Timeout | null = null;
  private destroyed = false;

  constructor(
    private readonly repository: NotificationRepository,
    private readonly queue: NotificationQueueService,
    private readonly listener: NotificationListenerService,
    private readonly worker: OrderEventWorker,
    private readonly consumer: OrderEventsConsumer,
    private readonly emailRepository: CustomerEmailRepository,
    private readonly emailWorker: CustomerEmailWorker,
  ) {}

  onApplicationBootstrap() {
    void this.boot();
  }

  onModuleDestroy() {
    this.destroyed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.consumerRetryTimer) clearTimeout(this.consumerRetryTimer);
  }

  private async boot(attempt = 0): Promise<void> {
    try {
      await this.repository.ensureSchema();
      await this.emailRepository.ensureSchema();
      if (!this.queue.ready) {
        await this.queue.start();
        await this.queue.workOrderEvents((job) => this.worker.handle(job));
        if (this.emailWorker.enabled) await this.queue.workCustomerEmails((job) => this.emailWorker.handle(job));
      }
      await this.listener.start();
      this.logger.log('Admin notification pipeline is up');
      void this.startConsumer();
    } catch (err) {
      if (this.destroyed) return;
      const delay = Math.min(30_000, 2_000 * 2 ** attempt);
      this.logger.error(`Notification pipeline failed to start (${(err as Error).message}); retry in ${delay}ms`);
      this.retryTimer = setTimeout(() => void this.boot(attempt + 1), delay);
    }
  }

  /** Separate from boot(): re-running boot would open a second LISTEN connection. */
  private async startConsumer(attempt = 0): Promise<void> {
    try {
      await this.consumer.start();
    } catch (err) {
      if (this.destroyed) return;
      const delay = Math.min(30_000, 2_000 * 2 ** attempt);
      this.logger.error(`Kafka order-events consumer failed to start (${(err as Error).message}); retry in ${delay}ms`);
      this.consumerRetryTimer = setTimeout(() => void this.startConsumer(attempt + 1), delay);
    }
  }
}
