import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdminNotificationType } from './notification.constants.js';
import type { OrderEventJob } from './notification.types.js';
import { OrderEventWorker } from './order-event.worker.js';

const event: OrderEventJob = {
  eventId: 'e-1',
  type: AdminNotificationType.ORDER_CANCELLED,
  orderNumber: 'ORD1',
  userId: 7,
  quantity: 2,
  totalAmount: '1500000.00',
  reason: 'Payment declined',
  occurredAt: '2026-12-20T04:00:00Z',
};

function makeWorker(findById: () => Promise<unknown>) {
  const repository = { create: vi.fn().mockResolvedValue({ id: 1 }) };
  const localizer = { render: vi.fn(() => ({ title: 't', message: 'm' })) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const worker = new OrderEventWorker(repository as any, { findById: vi.fn(findById) } as any, localizer as any);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const run = () => worker.handle({ data: event } as any);
  return { repository, run };
}

describe('OrderEventWorker', () => {
  it('stores the notification keyed by type + order with the username and a numeric amount', async () => {
    const { repository, run } = makeWorker(async () => ({ username: 'alice' }));
    await run();
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventKey: 'ORDER_CANCELLED:ORD1',
        type: 'ORDER_CANCELLED',
        data: expect.objectContaining({ username: 'alice', totalAmount: 1500000, reason: 'Payment declined' }),
      }),
    );
  });

  it('falls back to the user id when the user no longer exists', async () => {
    const { repository, run } = makeWorker(async () => {
      throw new NotFoundException('user.not_found');
    });
    await run();
    expect(repository.create.mock.calls[0][0].data.username).toBe('#7');
  });

  it('lets a database error through so pg-boss retries the job', async () => {
    const { repository, run } = makeWorker(async () => {
      throw new Error('connection lost');
    });
    await expect(run()).rejects.toThrow('connection lost');
    expect(repository.create).not.toHaveBeenCalled();
  });
});
