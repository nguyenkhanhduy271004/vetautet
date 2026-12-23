import {
  Controller,
  DefaultValuePipe,
  Get,
  Headers,
  HttpCode,
  MessageEvent,
  NotFoundException,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { Observable, interval, map, merge } from 'rxjs';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import type { Locale } from '../i18n/i18n.constants.js';
import { Lang } from '../i18n/lang.decorator.js';
import { NotificationLocalizer } from './notification.localizer.js';
import { NotificationListenerService } from './notification-listener.service.js';
import { NotificationRepository } from './notification.repository.js';
import type { AdminNotification, NotificationSignal } from './notification.types.js';

const HEARTBEAT_MS = 20_000;

@Roles(Role.ADMIN)
@Controller('admin/notifications')
export class NotificationController {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly listener: NotificationListenerService,
    private readonly localizer: NotificationLocalizer,
  ) {}

  /**
   * SSE stream. Events:
   *  - `ready`        { unreadCount }              once, on connect
   *  - `notification` AdminNotification            id = notification id (drives Last-Event-ID)
   *  - `read`         { ids } | `read_all` { upToId } read-state sync between admins/tabs
   *  - `ping`                                       heartbeat so proxies keep the socket open
   * On reconnect the client sends Last-Event-ID and gets everything it missed, replayed from the table.
   */
  @Sse('stream')
  stream(
    @Lang() locale: Locale,
    @Headers('last-event-id') lastEventIdHeader?: string,
    @Query('lastEventId') lastEventIdQuery?: string,
  ): Observable<MessageEvent> {
    const lastEventId = Number(lastEventIdHeader ?? lastEventIdQuery ?? 0) || 0;

    const events$ = new Observable<MessageEvent>((subscriber) => {
      let lastSentId = lastEventId;
      let replaying = lastEventId > 0;
      const buffered: NotificationSignal[] = [];

      const emitNotification = (n: AdminNotification) => {
        if (n.id <= lastSentId) return; // dedupe the replay/live overlap
        lastSentId = n.id;
        subscriber.next({ id: String(n.id), type: 'notification', data: this.localizer.localize(n, locale) });
      };
      const emitSignal = (signal: NotificationSignal) => {
        if (signal.kind === 'created') emitNotification(signal.notification);
        else if (signal.kind === 'read') subscriber.next({ type: 'read', data: { ids: signal.ids } });
        else subscriber.next({ type: 'read_all', data: { upToId: signal.upToId } });
      };

      // Subscribe to live signals *before* querying, buffering them, so nothing that commits while
      // the replay query runs slips through the gap.
      const live = this.listener.signals$.subscribe({
        next: (signal) => (replaying ? buffered.push(signal) : emitSignal(signal)),
        complete: () => subscriber.complete(),
      });

      void (async () => {
        try {
          const unreadCount = await this.repository.unreadCount();
          subscriber.next({ type: 'ready', data: { unreadCount }, retry: 3000 } as MessageEvent);
          if (replaying) {
            const missed = await this.repository.listAfter(lastEventId);
            missed.forEach(emitNotification);
          }
        } catch (err) {
          subscriber.error(err);
          return;
        } finally {
          replaying = false;
        }
        buffered.splice(0).forEach(emitSignal);
      })();

      return () => live.unsubscribe();
    });

    const heartbeat$ = interval(HEARTBEAT_MS).pipe(map(() => ({ type: 'ping', data: String(Date.now()) }) as MessageEvent));
    return merge(events$, heartbeat$);
  }

  @Get()
  async list(
    @Lang() locale: Locale,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('beforeId', new DefaultValuePipe(0), ParseIntPipe) beforeId: number,
    @Query('unreadOnly', new DefaultValuePipe(false), ParseBoolPipe) unreadOnly: boolean,
  ) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const [items, unreadCount] = await Promise.all([
      this.repository.list({ limit: safeLimit + 1, beforeId: beforeId || undefined, unreadOnly }),
      this.repository.unreadCount(),
    ]);
    const hasMore = items.length > safeLimit;
    return { items: items.slice(0, safeLimit).map((n) => this.localizer.localize(n, locale)), unreadCount, hasMore };
  }

  @Get('unread-count')
  async unreadCount() {
    return { unreadCount: await this.repository.unreadCount() };
  }

  @Patch(':id/read')
  @HttpCode(204)
  async markRead(@Param('id', ParseIntPipe) id: number) {
    const found = await this.repository.markRead(id);
    if (!found) throw new NotFoundException('notification.not_found');
  }

  @Post('read-all')
  async markAllRead() {
    return { updated: await this.repository.markAllRead() };
  }
}
