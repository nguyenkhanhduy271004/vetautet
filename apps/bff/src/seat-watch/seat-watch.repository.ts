import { Inject, Injectable } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { PG_POOL } from '../notification/notification.constants.js';

export interface SeatWatch {
  id: number;
  userId: number;
  tripId: number;
  ticketItemId: number;
  quantity: number;
}

const COLUMNS = `id::int, user_id::int AS "userId", trip_id::int AS "tripId", ticket_item_id::int AS "ticketItemId", quantity`;

/** Customers waiting for seats of a sold-out class. A row stays after the email went out, with notified_at set. */
@Injectable()
export class SeatWatchRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async ensureSchema(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS seat_watch (
        id             BIGSERIAL   PRIMARY KEY,
        user_id        BIGINT      NOT NULL,
        trip_id        BIGINT      NOT NULL,
        ticket_item_id BIGINT      NOT NULL,
        quantity       INT         NOT NULL,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        notified_at    TIMESTAMPTZ
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uk_seat_watch_waiting ON seat_watch (user_id, ticket_item_id) WHERE notified_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_seat_watch_item ON seat_watch (ticket_item_id, notified_at);`);
  }

  async waitingOf(userId: number): Promise<SeatWatch[]> {
    const { rows } = await this.pool.query<SeatWatch>(
      `SELECT ${COLUMNS} FROM seat_watch WHERE user_id = $1 AND notified_at IS NULL ORDER BY id`,
      [userId],
    );
    return rows;
  }

  async add(watch: Omit<SeatWatch, 'id'>): Promise<void> {
    await this.pool.query(
      `INSERT INTO seat_watch (user_id, trip_id, ticket_item_id, quantity) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, ticket_item_id) WHERE notified_at IS NULL DO UPDATE SET quantity = EXCLUDED.quantity`,
      [watch.userId, watch.tripId, watch.ticketItemId, watch.quantity],
    );
  }

  async remove(userId: number, ticketItemId: number): Promise<void> {
    await this.pool.query('DELETE FROM seat_watch WHERE user_id = $1 AND ticket_item_id = $2 AND notified_at IS NULL', [userId, ticketItemId]);
  }

  /** Runs on one gateway instance at a time; the others skip their turn. */
  async exclusively(run: () => Promise<void>): Promise<void> {
    const client: PoolClient = await this.pool.connect();
    try {
      const { rows } = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', ['seat_watch']);
      if (!rows[0].locked) return;
      try {
        await run();
      } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', ['seat_watch']);
      }
    } finally {
      client.release();
    }
  }

  /** Everybody still waiting, first come first. */
  async waiting(): Promise<SeatWatch[]> {
    const { rows } = await this.pool.query<SeatWatch>(`SELECT ${COLUMNS} FROM seat_watch WHERE notified_at IS NULL ORDER BY id`);
    return rows;
  }

  /** Seats offered to others within the last minutes, by ticket item: those people should get their chance first. */
  async recentlyOffered(minutes: number): Promise<Map<number, number>> {
    const { rows } = await this.pool.query<{ ticketItemId: number; quantity: number }>(
      `SELECT ticket_item_id::int AS "ticketItemId", SUM(quantity)::int AS quantity FROM seat_watch
       WHERE notified_at > now() - make_interval(mins => $1) GROUP BY ticket_item_id`,
      [minutes],
    );
    return new Map(rows.map((row) => [row.ticketItemId, row.quantity]));
  }

  async markNotified(id: number): Promise<void> {
    await this.pool.query('UPDATE seat_watch SET notified_at = now() WHERE id = $1', [id]);
  }

  /** The train left or was cancelled: nothing to wait for. */
  async dropTrip(tripId: number): Promise<void> {
    await this.pool.query('DELETE FROM seat_watch WHERE trip_id = $1 AND notified_at IS NULL', [tripId]);
  }
}
