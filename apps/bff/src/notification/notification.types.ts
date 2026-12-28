import { AdminNotificationType, type OrderEventType } from './notification.constants.js';

/**
 * An order lifecycle event as Java publishes it on Kafka (OrderEvent.java), and the payload of the
 * pg-boss jobs it becomes. totalAmount is a decimal string so money never passes through a float.
 */
export interface OrderEvent {
  eventId: string;
  type: OrderEventType;
  orderNumber: string;
  userId: number;
  quantity?: number;
  totalAmount?: string | null;
  paymentMethod?: string | null;
  reason?: string | null;
  occurredAt: string;
}

/** Names an event across re-deliveries. An order returns tickets more than once; `reason` tells the returns apart. */
export function eventKey({ type, orderNumber, reason }: Pick<OrderEvent, 'type' | 'orderNumber' | 'reason'>): string {
  return type === 'ORDER_TICKETS_RETURNED' ? `${type}:${reason}` : `${type}:${orderNumber}`;
}

/** An event admins hear about. */
export interface OrderEventJob extends OrderEvent {
  type: AdminNotificationType;
}

export interface AdminNotification {
  id: number;
  type: AdminNotificationType;
  title: string;
  message: string;
  data: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

/** What travels over pg_notify (and then over SSE). */
export type NotificationSignal =
  | { kind: 'created'; notification: AdminNotification }
  | { kind: 'read'; ids: number[] }
  | { kind: 'read_all'; upToId: number };
