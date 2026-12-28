import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import type { Job } from 'pg-boss';
import { CUSTOMER_EMAIL_DLQ, CUSTOMER_EMAIL_QUEUE, ORDER_EVENT_DLQ, ORDER_EVENT_QUEUE } from './notification.constants.js';
import { eventKey, type OrderEvent, type OrderEventJob } from './notification.types.js';
import { notifyDatabaseUrl } from './pg-pool.provider.js';

/** Thin wrapper over pg-boss: owns the instance, the queues, and the send/work calls. */
@Injectable()
export class NotificationQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueueService.name);
  private boss: PgBoss | null = null;

  constructor(private readonly config: ConfigService) {}

  get ready(): boolean {
    return this.boss !== null;
  }

  async start(): Promise<void> {
    const boss = new PgBoss({
      connectionString: notifyDatabaseUrl(this.config),
      schema: 'pgboss',
      // Wakes the worker through LISTEN/NOTIFY as soon as a job is sent instead of waiting for the
      // next poll, so the admin sees the toast within milliseconds of the order.
      useListenNotify: true,
      max: 5,
    });
    boss.on('error', (err) => this.logger.error(`pg-boss: ${err.message}`));
    await boss.start();

    await boss.createQueue(ORDER_EVENT_DLQ, { retentionSeconds: 14 * 24 * 3600 });
    await boss.createQueue(ORDER_EVENT_QUEUE, {
      notify: true,
      retryLimit: 5,
      retryDelay: 2,
      retryBackoff: true,
      retryDelayMax: 60,
      expireInSeconds: 60,
      deadLetter: ORDER_EVENT_DLQ,
    });
    await boss.createQueue(CUSTOMER_EMAIL_DLQ, { retentionSeconds: 14 * 24 * 3600 });
    // Retries for about half a day: a ticket is worth waiting for the mail server to come back.
    await boss.createQueue(CUSTOMER_EMAIL_QUEUE, {
      notify: true,
      retryLimit: 16,
      retryDelay: 15,
      retryBackoff: true,
      retryDelayMax: 3600,
      expireInSeconds: 120,
      deadLetter: CUSTOMER_EMAIL_DLQ,
    });
    this.boss = boss;
    this.logger.log('pg-boss started');
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 10_000 }).catch(() => undefined);
  }

  async enqueueOrderEvent(event: OrderEventJob): Promise<string | null> {
    if (!this.boss) throw new Error('pg-boss is not started');
    // singletonKey: a Kafka re-delivery (outbox or consumer at-least-once) doesn't queue it twice.
    return this.boss.send(ORDER_EVENT_QUEUE, event, {
      singletonKey: `${event.type}:${event.orderNumber}`,
    });
  }

  async enqueueCustomerEmail(event: OrderEvent): Promise<string | null> {
    if (!this.boss) throw new Error('pg-boss is not started');
    return this.boss.send(CUSTOMER_EMAIL_QUEUE, event, { singletonKey: eventKey(event) });
  }

  async workCustomerEmails(handler: (job: Job<OrderEvent>) => Promise<void>): Promise<void> {
    if (!this.boss) throw new Error('pg-boss is not started');
    await this.boss.work<OrderEvent>(
      CUSTOMER_EMAIL_QUEUE,
      // Two at a time: each holds a connection of the shared pool while the mail server answers.
      { batchSize: 1, burstWhenBatchFull: true, localConcurrency: 2, notifyPollingIntervalSeconds: 5 },
      async (jobs) => {
        for (const job of jobs) await handler(job);
      },
    );
  }

  async workOrderEvents(handler: (job: Job<OrderEventJob>) => Promise<void>): Promise<void> {
    if (!this.boss) throw new Error('pg-boss is not started');
    await this.boss.work<OrderEventJob>(
      ORDER_EVENT_QUEUE,
      {
        // One job per fetch keeps retries per order (a throwing batch would retry all of it).
        batchSize: 1,
        // A burst of orders sends many NOTIFYs that wake a worker only a few times; without this a
        // worker then sleeps the 30s notify backstop between jobs, draining a backlog of hundreds
        // at one job per 30s (seen in the gateway benchmark). Keep fetching while jobs are there.
        burstWhenBatchFull: true,
        localConcurrency: 4,
        // Backstop poll if a NOTIFY is ever missed (listener reconnecting, etc.).
        notifyPollingIntervalSeconds: 5,
      },
      async (jobs) => {
        for (const job of jobs) await handler(job);
      },
    );
  }
}
