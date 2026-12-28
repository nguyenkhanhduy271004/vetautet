import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, logLevel, type Consumer } from 'kafkajs';
import { registerLz4Codec } from './kafka-lz4.codec.js';
import { CustomerEmailWorker } from '../customer-email/customer-email.worker.js';
import { AdminNotificationType, CUSTOMER_EMAIL_TYPES, ORDER_EVENTS_TOPIC } from './notification.constants.js';
import { NotificationQueueService } from './notification-queue.service.js';
import type { OrderEvent, OrderEventJob } from './notification.types.js';

const ADMIN_TYPES = new Set<string>(Object.values(AdminNotificationType));
const EMAIL_TYPES = new Set<string>(CUSTOMER_EMAIL_TYPES);

registerLz4Codec();

/**
 * Reads the Java order service's lifecycle events off Kafka and hands each to pg-boss. All gateway
 * instances share one consumer group, so each event is enqueued once; the stored notification then
 * reaches every instance's SSE clients through pg_notify.
 *
 * The offset is committed only after pg-boss has the job, so a crash re-delivers instead of losing
 * the event; the re-delivery is absorbed by the pg-boss singletonKey and the notification eventKey.
 */
@Injectable()
export class OrderEventsConsumer implements OnModuleDestroy {
  private readonly logger = new Logger(OrderEventsConsumer.name);
  private consumer: Consumer | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly queue: NotificationQueueService,
    private readonly emails: CustomerEmailWorker,
  ) {}

  async start(): Promise<void> {
    if (this.consumer) return;
    const brokers = this.config.get<string>('KAFKA_BROKERS', 'localhost:9092').split(',').map((b) => b.trim());
    const kafka = new Kafka({
      clientId: 'vetautet-gateway',
      brokers,
      logLevel: logLevel.WARN,
      retry: { retries: 10, initialRetryTime: 500, maxRetryTime: 30_000 },
    });
    const consumer = kafka.consumer({
      groupId: this.config.get<string>('KAFKA_ADMIN_NOTIFIER_GROUP', 'vetautet-admin-notifier'),
    });
    await consumer.connect();
    // A brand-new group starts at the tail: replaying the topic's whole retention on first deploy
    // would flood admins with stale notifications. From then on the committed offset is the cursor.
    await consumer.subscribe({ topic: ORDER_EVENTS_TOPIC, fromBeginning: false });
    await consumer.run({
      eachMessage: async ({ message, partition }) => {
        const event = this.parse(message.value?.toString(), partition, message.offset);
        // Throwing leaves the offset uncommitted; kafkajs retries the message with backoff.
        if (event) await this.dispatch(event);
      },
    });
    this.consumer = consumer;
    this.logger.log(`Consuming ${ORDER_EVENTS_TOPIC} from ${brokers.join(',')}`);
  }

  /** Both sends may repeat after a crash in between; the workers ignore what they have already done. */
  async dispatch(event: OrderEvent): Promise<void> {
    if (ADMIN_TYPES.has(event.type)) await this.queue.enqueueOrderEvent(event as OrderEventJob);
    if (EMAIL_TYPES.has(event.type) && this.emails.enabled) await this.queue.enqueueCustomerEmail(event);
  }

  async onModuleDestroy() {
    await this.consumer?.disconnect().catch(() => undefined);
  }

  /** A malformed or unknown event is logged and skipped: retrying it would block its partition forever. */
  parse(raw: string | undefined, partition: number, offset: string): OrderEvent | null {
    try {
      const event = JSON.parse(raw ?? '') as Partial<OrderEvent>;
      if (typeof event.type !== 'string' || !(ADMIN_TYPES.has(event.type) || EMAIL_TYPES.has(event.type))) {
        this.logger.warn(`Skipping order event of unknown type ${String(event.type)} at ${partition}/${offset}`);
        return null;
      }
      if (!event.orderNumber || typeof event.userId !== 'number') {
        this.logger.warn(`Skipping incomplete order event at ${partition}/${offset}`);
        return null;
      }
      return { ...event, occurredAt: event.occurredAt ?? new Date().toISOString() } as OrderEvent;
    } catch {
      this.logger.warn(`Skipping unparseable order event at ${partition}/${offset}`);
      return null;
    }
  }
}
