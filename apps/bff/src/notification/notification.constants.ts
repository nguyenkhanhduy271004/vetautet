// Queue / channel names shared by the producer, the pg-boss worker and the LISTEN side.
export const PG_POOL = Symbol('NOTIFY_PG_POOL');

/** pg-boss queue: one job per order event the admin should hear about. */
export const ORDER_EVENT_QUEUE = 'admin-notification.order-event';
/** Jobs that exhausted their retries land here (inspect with pg-boss dashboard / SQL). */
export const ORDER_EVENT_DLQ = 'admin-notification.order-event.dlq';

/** pg-boss queue: one job per email a customer should get. */
export const CUSTOMER_EMAIL_QUEUE = 'customer-email';
export const CUSTOMER_EMAIL_DLQ = 'customer-email.dlq';

/** Postgres NOTIFY channel; every nestjs instance LISTENs on it and fans out to its SSE clients. */
export const NOTIFY_CHANNEL = 'admin_notification';

/** Kafka topic the Java order service publishes its lifecycle events on (through its outbox). */
export const ORDER_EVENTS_TOPIC = 'vetautet.order.events';

/** The reason Java gives when the customer returned the order; other reasons are free text. */
export const CUSTOMER_RETURN = 'CUSTOMER_RETURN';
/** The reason when the railway called the train off. */
export const TRIP_CANCELLED = 'TRIP_CANCELLED';

/** The OrderEvent.Type values of the Java side that admins hear about. */
export enum AdminNotificationType {
  ORDER_PLACED = 'ORDER_PLACED',
  ORDER_PAYMENT_SUBMITTED = 'ORDER_PAYMENT_SUBMITTED',
  ORDER_PAID = 'ORDER_PAID',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  ORDER_EXPIRED = 'ORDER_EXPIRED',
}

/** What a customer is mailed about. Tickets go out on ORDER_COMPLETED: ORDER_PAID comes before they are issued. */
export const CUSTOMER_EMAIL_TYPES = [
  'ORDER_COMPLETED',
  'ORDER_CANCELLED',
  'ORDER_TICKETS_RETURNED',
  'ORDER_DEPARTING',
] as const;

export type OrderEventType = AdminNotificationType | `${AdminNotificationType}` | (typeof CUSTOMER_EMAIL_TYPES)[number];
