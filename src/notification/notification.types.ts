import { AdminNotificationType } from './notification.constants.js';

/** Payload of a pg-boss job: what the HTTP request knew when the event happened. */
export interface OrderEventJob {
  type: AdminNotificationType;
  orderNumber: string;
  userId: number;
  username: string;
  quantity?: number;
  paymentMethod?: string;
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
