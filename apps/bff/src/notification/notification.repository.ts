import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { NOTIFY_CHANNEL, PG_POOL } from './notification.constants.js';
import type { AdminNotification, NotificationSignal } from './notification.types.js';

interface NotificationRow {
  id: string;
  type: AdminNotification['type'];
  title: string;
  message: string;
  data: Record<string, unknown>;
  read_at: Date | null;
  created_at: Date;
}

const toNotification = (row: NotificationRow): AdminNotification => ({
  id: Number(row.id),
  type: row.type,
  title: row.title,
  message: row.message,
  data: row.data,
  readAt: row.read_at ? row.read_at.toISOString() : null,
  createdAt: row.created_at.toISOString(),
});

// The INSERT trigger is what publishes 'created' signals: any row that lands in the table, from
// this service or a manual INSERT, reaches every connected admin. NOTIFY is transactional, so
// listeners only hear about rows that actually committed.
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS admin_notification (
  id          BIGSERIAL PRIMARY KEY,
  event_key   TEXT        NOT NULL UNIQUE,
  type        TEXT        NOT NULL,
  title       TEXT        NOT NULL,
  message     TEXT        NOT NULL,
  data        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_notification_unread_idx
  ON admin_notification (id) WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION admin_notification_notify() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('${NOTIFY_CHANNEL}', json_build_object(
    'kind', 'created',
    'notification', json_build_object(
      'id', NEW.id,
      'type', NEW.type,
      'title', NEW.title,
      'message', NEW.message,
      'data', NEW.data,
      'readAt', NEW.read_at,
      'createdAt', NEW.created_at
    )
  )::text);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_notification_notify_trg ON admin_notification;
CREATE TRIGGER admin_notification_notify_trg
  AFTER INSERT ON admin_notification
  FOR EACH ROW EXECUTE FUNCTION admin_notification_notify();
`;

@Injectable()
export class NotificationRepository implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationRepository.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleDestroy() {
    await this.pool.end();
  }

  /** Idempotent; an advisory lock keeps several instances booting at once from racing on the DDL. */
  async ensureSchema(): Promise<void> {
    await this.inTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['admin_notification_schema']);
      await client.query(SCHEMA_SQL);
    });
    this.logger.log('admin_notification schema ready');
  }

  /**
   * Inserts once per eventKey (pg-boss may run a job more than once: retries, an expired claim).
   * Returns null when the event was already recorded.
   */
  async create(input: {
    eventKey: string;
    type: AdminNotification['type'];
    title: string;
    message: string;
    data: Record<string, unknown>;
  }): Promise<AdminNotification | null> {
    const { rows } = await this.pool.query<NotificationRow>(
      `INSERT INTO admin_notification (event_key, type, title, message, data)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (event_key) DO NOTHING
       RETURNING *`,
      [input.eventKey, input.type, input.title, input.message, JSON.stringify(input.data)],
    );
    return rows[0] ? toNotification(rows[0]) : null;
  }

  async list(opts: { limit: number; beforeId?: number; unreadOnly?: boolean }): Promise<AdminNotification[]> {
    const params: unknown[] = [opts.limit];
    const where: string[] = [];
    if (opts.beforeId) {
      params.push(opts.beforeId);
      where.push(`id < $${params.length}`);
    }
    if (opts.unreadOnly) where.push('read_at IS NULL');
    const { rows } = await this.pool.query<NotificationRow>(
      `SELECT * FROM admin_notification
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY id DESC LIMIT $1`,
      params,
    );
    return rows.map(toNotification);
  }

  /** Everything after an SSE client's Last-Event-ID, oldest first, so a reconnect misses nothing. */
  async listAfter(afterId: number, limit = 200): Promise<AdminNotification[]> {
    const { rows } = await this.pool.query<NotificationRow>(
      'SELECT * FROM admin_notification WHERE id > $1 ORDER BY id ASC LIMIT $2',
      [afterId, limit],
    );
    return rows.map(toNotification);
  }

  async unreadCount(): Promise<number> {
    const { rows } = await this.pool.query<{ count: string }>(
      'SELECT count(*) FROM admin_notification WHERE read_at IS NULL',
    );
    return Number(rows[0].count);
  }

  /** Returns false when the notification doesn't exist; marking an already-read one is a no-op. */
  async markRead(id: number): Promise<boolean> {
    return this.inTransaction(async (client) => {
      const { rows } = await client.query<{ read_at: Date | null }>(
        'SELECT read_at FROM admin_notification WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!rows[0]) return false;
      if (!rows[0].read_at) {
        await client.query('UPDATE admin_notification SET read_at = now() WHERE id = $1', [id]);
        await this.signal(client, { kind: 'read', ids: [id] });
      }
      return true;
    });
  }

  async markAllRead(): Promise<number> {
    return this.inTransaction(async (client) => {
      const { rows } = await client.query<{ id: string }>(
        'UPDATE admin_notification SET read_at = now() WHERE read_at IS NULL RETURNING id',
      );
      if (rows.length) {
        const upToId = Math.max(...rows.map((r) => Number(r.id)));
        await this.signal(client, { kind: 'read_all', upToId });
      }
      return rows.length;
    });
  }

  /** Read-state changes are broadcast too, so other admin tabs/instances update their badge. */
  private async signal(client: PoolClient, signal: NotificationSignal) {
    await client.query('SELECT pg_notify($1, $2)', [NOTIFY_CHANNEL, JSON.stringify(signal)]);
  }

  private async inTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
