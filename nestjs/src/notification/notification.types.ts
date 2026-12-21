import { AdminNotificationType } from './notification.constants.js';

/**
 * An order lifecycle event as Java publishes it on Kafka (OrderEvent.java), and the payload of the
 * pg-boss job it becomes. totalAmount is a decimal string so money never passes through a float.
 */
export interface OrderEventJob {
  eventId: string;
  type: AdminNotificationType;
  orderNumber: string;
  userId: number;
  quantity?: number;
  totalAmount?: string | null;
  paymentMethod?: string | null;
  reason?: string | null;
  occurredAt: string;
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
