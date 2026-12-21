import { describe, expect, it, vi } from 'vitest';
import { OrderEventsConsumer } from './order-events.consumer.js';

function makeConsumer() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new OrderEventsConsumer({ get: vi.fn() } as any, { enqueueOrderEvent: vi.fn() } as any);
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
