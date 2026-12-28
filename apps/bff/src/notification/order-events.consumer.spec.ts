import { describe, expect, it, vi } from 'vitest';
import { OrderEventsConsumer } from './order-events.consumer.js';

function makeConsumer() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new OrderEventsConsumer({ get: vi.fn() } as any, { enqueueOrderEvent: vi.fn() } as any, { enabled: true } as any);
}

const javaEvent = {
  eventId: 'e-1',
  type: 'ORDER_PAID',
  orderNumber: 'ORD1',
  userId: 7,
  quantity: 2,
  totalAmount: '1500000.00',
  paymentMethod: 'VNPAY',
  reason: null,
  occurredAt: '2026-12-20T04:00:00Z',
};

describe('OrderEventsConsumer.parse', () => {
  it('accepts the event exactly as Java serializes it', () => {
    expect(makeConsumer().parse(JSON.stringify(javaEvent), 0, '1')).toEqual(javaEvent);
  });

  it('skips unknown types, incomplete events and garbage instead of blocking the partition', () => {
    const consumer = makeConsumer();
    expect(consumer.parse(JSON.stringify({ ...javaEvent, type: 'ORDER_SHIPPED' }), 0, '1')).toBeNull();
    expect(consumer.parse(JSON.stringify({ ...javaEvent, userId: undefined }), 0, '2')).toBeNull();
    expect(consumer.parse('{not json', 0, '3')).toBeNull();
    expect(consumer.parse(undefined, 0, '4')).toBeNull();
  });
});

describe('OrderEventsConsumer.dispatch', () => {
  async function queuesFor(type: string, emailEnabled = true) {
    const queue = { enqueueOrderEvent: vi.fn(), enqueueCustomerEmail: vi.fn() };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const consumer = new OrderEventsConsumer({ get: vi.fn() } as any, queue as any, { enabled: emailEnabled } as any);
    await consumer.dispatch(consumer.parse(JSON.stringify({ ...javaEvent, type }), 0, '1')!);
    return [queue.enqueueOrderEvent.mock.calls.length, queue.enqueueCustomerEmail.mock.calls.length];
  }

  it('sends each event to the admins, the customer or both', async () => {
    expect(await queuesFor('ORDER_PAID')).toEqual([1, 0]);
    expect(await queuesFor('ORDER_COMPLETED')).toEqual([0, 1]);
    expect(await queuesFor('ORDER_CANCELLED')).toEqual([1, 1]);
  });

  it('queues no emails while email is off', async () => {
    expect(await queuesFor('ORDER_COMPLETED', false)).toEqual([0, 0]);
    expect(await queuesFor('ORDER_CANCELLED', false)).toEqual([1, 0]);
  });
});
