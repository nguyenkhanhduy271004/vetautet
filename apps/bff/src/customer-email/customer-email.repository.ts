import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../notification/notification.constants.js';

/** Remembers which emails went out: order events and pg-boss jobs may both arrive more than once. */
@Injectable()
export class CustomerEmailRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async ensureSchema(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['customer_email_schema']);
      await client.query(`CREATE TABLE IF NOT EXISTS customer_email (
        event_key TEXT        PRIMARY KEY,
        sent_at   TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Runs send() unless it already succeeded for this key; returns whether it ran. The row is committed only
   * after sending, and a second worker with the same key waits on it, so a failure is retried and a success is not.
   */
  async sendOnce(eventKey: string, send: () => Promise<void>): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rowCount } = await client.query(
        'INSERT INTO customer_email (event_key) VALUES ($1) ON CONFLICT DO NOTHING',
        [eventKey],
      );
      if (rowCount) await send();
      await client.query('COMMIT');
      return Boolean(rowCount);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
