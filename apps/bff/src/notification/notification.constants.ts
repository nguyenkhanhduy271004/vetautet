// Queue / channel names shared by the producer, the pg-boss worker and the LISTEN side.
export const PG_POOL = Symbol('NOTIFY_PG_POOL');

/** pg-boss queue: one job per order event the admin should hear about. */
export const ORDER_EVENT_QUEUE = 'admin-notification.order-event';
/** Jobs that exhausted their retries land here (inspect with pg-boss dashboard / SQL). */
export const ORDER_EVENT_DLQ = 'admin-notification.order-event.dlq';

/** Postgres NOTIFY channel; every nestjs instance LISTENs on it and fans out to its SSE clients. */
export const NOTIFY_CHANNEL = 'admin_notification';

/** Kafka topic the Java order service publishes its lifecycle events on (through its outbox). */
export const ORDER_EVENTS_TOPIC = 'vetautet.order.events';

/** Mirrors OrderEvent.Type on the Java side. */
export enum AdminNotificationType {
  ORDER_PLACED = 'ORDER_PLACED',
  ORDER_PAYMENT_SUBMITTED = 'ORDER_PAYMENT_SUBMITTED',
  ORDER_PAID = 'ORDER_PAID',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  ORDER_EXPIRED = 'ORDER_EXPIRED',
}
