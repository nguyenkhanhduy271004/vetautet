import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { PaymentLinksService } from '../order/payment-links.service.js';
import type { SeatWatch } from './seat-watch.repository.js';
import { SeatWatchService } from './seat-watch.service.js';

const watch = (id: number, quantity: number): SeatWatch => ({ id, userId: id, tripId: 9, ticketItemId: 5, quantity });

function setUp(stock: number, waiting: SeatWatch[], options: { offered?: number; departure?: string; tripError?: object } = {}) {
  const repository = {
    exclusively: (run: () => Promise<void>) => run(),
    waiting: async () => waiting,
    waitingOf: async () => [],
    recentlyOffered: async () => new Map([[5, options.offered ?? 0]]),
    markNotified: vi.fn(),
    dropTrip: vi.fn(),
    add: vi.fn(),
  };
  const mail = { enabled: true, send: vi.fn(async (_to: string, _mail: { text: string }) => undefined) };
  const trip = {
    tripId: 9, trainName: 'SE1', originName: 'Hà Nội', destinationName: 'Sài Gòn', departureTime: options.departure ?? '2099-01-01T06:00:00',
    seatClasses: [{ ticketItemId: 5, seatClass: 'Ghế mềm', stockAvailable: stock }],
  };
  const getTrip = async () => {
    if (options.tripError) throw options.tripError;
    return trip;
  };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const service = new SeatWatchService(
    repository as any,
    { getTrip } as any,
    { getAccount: async (id: number) => ({ email: `u${id}@example.com` }) } as any,
    mail as any,
    new PaymentLinksService(new ConfigService({ PAYMENT_RETURN_TARGETS: 'https://web.test' })),
  );
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return { service, repository, mail };
}

describe('SeatWatchService', () => {
  it('tells only as many people as there are seats for, first come first', async () => {
    const { service, repository, mail } = setUp(3, [watch(1, 2), watch(2, 2), watch(3, 1)]);
    await service.notifyWaiting();
    expect(mail.send.mock.calls.map(([to]) => to)).toEqual(['u1@example.com', 'u3@example.com']);
    expect(repository.markNotified.mock.calls).toEqual([[1], [3]]);
    expect(mail.send.mock.calls[0][1].text).toContain('https://web.test/trips/9');
  });

  it('leaves seats to those who were told a moment ago', async () => {
    const { service, mail } = setUp(2, [watch(3, 1)], { offered: 2 });
    await service.notifyWaiting();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('forgets trains that left or were cancelled, but not when the order service is down', async () => {
    const left = setUp(5, [watch(1, 1)], { departure: '2020-01-01T06:00:00' });
    await left.service.notifyWaiting();
    expect(left.repository.dropTrip).toHaveBeenCalledWith(9);
    const cancelled = setUp(5, [watch(1, 1)], { tripError: { code: 5 } });
    await cancelled.service.notifyWaiting();
    expect(cancelled.repository.dropTrip).toHaveBeenCalledWith(9);
    const down = setUp(5, [watch(1, 1)], { tripError: { code: 14 } });
    await expect(down.service.notifyWaiting()).rejects.toEqual({ code: 14 });
    expect(down.repository.dropTrip).not.toHaveBeenCalled();
  });

  it('does not take a request for seats that can be booked right now', async () => {
    const { service, repository } = setUp(2, []);
    await expect(service.watch(1, 9, 5, 2)).rejects.toThrow('watch.seats_available');
    await service.watch(1, 9, 5, 3);
    expect(repository.add).toHaveBeenCalledWith({ userId: 1, tripId: 9, ticketItemId: 5, quantity: 3 });
  });
});
