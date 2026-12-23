import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { Observable, Subject } from 'rxjs';
import { NOTIFY_CHANNEL } from './notification.constants.js';
import type { NotificationSignal } from './notification.types.js';
import { notifyDatabaseUrl } from './pg-pool.provider.js';

/**
 * Holds one dedicated connection that LISTENs on the notification channel and re-publishes each
 * NOTIFY on an in-process Subject. Every nestjs replica runs its own listener, so an event raised
 * by replica A reaches admins whose SSE connection happens to be on replica B.
 * LISTEN cannot go through the pool: the subscription belongs to one session.
 */
@Injectable()
export class NotificationListenerService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationListenerService.name);
  private readonly signals = new Subject<NotificationSignal>();
  private client: pg.Client | null = null;
  private stopped = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private attempt = 0;

  constructor(private readonly config: ConfigService) {}

  get signals$(): Observable<NotificationSignal> {
    return this.signals.asObservable();
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.signals.complete();
    await this.client?.end().catch(() => undefined);
  }

  private async connect(): Promise<void> {
    const client = new pg.Client({
      connectionString: notifyDatabaseUrl(this.config),
      keepAlive: true,
    });
    client.on('notification', (msg) => {
      if (msg.channel !== NOTIFY_CHANNEL || !msg.payload) return;
      try {
        this.signals.next(JSON.parse(msg.payload) as NotificationSignal);
      } catch (err) {
        this.logger.warn(`Bad NOTIFY payload: ${(err as Error).message}`);
      }
    });
    client.on('error', (err) => {
      this.logger.error(`LISTEN connection error: ${err.message}`);
      this.scheduleReconnect(client);
    });
    client.on('end', () => this.scheduleReconnect(client));

    try {
      await client.connect();
      await client.query(`LISTEN ${NOTIFY_CHANNEL}`);
      this.client = client;
      this.attempt = 0;
      this.logger.log(`Listening on channel "${NOTIFY_CHANNEL}"`);
    } catch (err) {
      this.logger.error(`LISTEN connect failed: ${(err as Error).message}`);
      this.scheduleReconnect(client);
    }
  }

  // NOTIFYs sent while disconnected are lost - that's fine: SSE clients replay via Last-Event-ID
  // against the table, which is the source of truth.
  private scheduleReconnect(failed: pg.Client) {
    if (this.stopped || this.reconnectTimer || (this.client && this.client !== failed)) return;
    this.client = null;
    failed.removeAllListeners('end');
    failed.end().catch(() => undefined);
    const delay = Math.min(30_000, 1_000 * 2 ** this.attempt++);
    this.logger.warn(`Reconnecting LISTEN in ${delay}ms`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }
}
