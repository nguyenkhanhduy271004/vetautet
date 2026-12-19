import { Subject, firstValueFrom, take, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminNotificationType } from './notification.constants.js';
import { NotificationController } from './notification.controller.js';
import type { AdminNotification, NotificationSignal } from './notification.types.js';

const n = (id: number): AdminNotification => ({
  id,
  type: AdminNotificationType.ORDER_PLACED,
  title: `t${id}`,
  message: 'm',
  data: {},
  readAt: null,
  createdAt: new Date().toISOString(),
});

function setup(missed: AdminNotification[]) {
  const signals = new Subject<NotificationSignal>();
  let releaseReplay!: () => void;
  const replayGate = new Promise<void>((r) => (releaseReplay = r));
  const repository = {
    unreadCount: vi.fn().mockResolvedValue(7),
    listAfter: vi.fn(async () => {
      await replayGate;
      return missed;
    }),
  };
  const localizer = { localize: (x: AdminNotification) => x };
  const controller = new NotificationController(
    repository as never,
    { signals$: signals.asObservable() } as never,
    localizer as never,
  );
  return { controller, signals, repository, releaseReplay };
}

describe('NotificationController.stream', () => {
  it('replays missed rows after Last-Event-ID, then live ones, without gaps or duplicates', async () => {
    const { controller, signals, releaseReplay } = setup([n(11), n(12)]);
    const received = firstValueFrom(controller.stream('vi', '10').pipe(take(5), toArray()));

    await Promise.resolve();
    // Arrives while the replay query is still running: 12 overlaps the replay, 13 is new.
    signals.next({ kind: 'created', notification: n(12) });
    signals.next({ kind: 'created', notification: n(13) });
    signals.next({ kind: 'read', ids: [11] });
    releaseReplay();

    const events = await received;
    expect(events.map((e) => [e.type, e.id])).toEqual([
      ['ready', undefined],
      ['notification', '11'],
      ['notification', '12'],
      ['notification', '13'],
      ['read', undefined],
    ]);
    expect(events[0].data).toEqual({ unreadCount: 7 });
  });

  it('skips the replay query on a fresh connection', async () => {
    const { controller, signals, repository } = setup([]);
    const received = firstValueFrom(controller.stream('vi', undefined, undefined).pipe(take(2), toArray()));
    await new Promise((r) => setTimeout(r, 0));
    signals.next({ kind: 'created', notification: n(1) });
    const events = await received;
    expect(events.map((e) => e.type)).toEqual(['ready', 'notification']);
    expect(repository.listAfter).not.toHaveBeenCalled();
  });
});
