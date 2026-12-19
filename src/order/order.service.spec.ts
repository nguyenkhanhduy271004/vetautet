import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrderService } from './order.service.js';
import type { PlaceOrderDto } from './dto/place-order.dto.js';

const user = { sub: 1, username: 'alice', role: 'USER' };
const dto = {
  ticketItemId: 5,
  quantity: 1,
  idempotencyKey: 'k',
  paymentMethod: 'VNPAY',
  deliveryMethod: 'E_TICKET',
  passengers: [{ passengerName: 'A', passengerId: '1' }],
} as unknown as PlaceOrderDto;

function makeService(placeResult: Record<string, unknown>, order: Record<string, unknown> = {}) {
  const client = {
    placeOrder: vi.fn().mockResolvedValue(placeResult),
    getOrder: vi.fn().mockResolvedValue(order),
  };
  const notifications = { publishOrderEvent: vi.fn() };
  const i18n = {
    has: vi.fn((key: string) => key === 'order.failure.SOLD_OUT'),
    t: vi.fn(() => 'Hết vé'),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new OrderService(client as any, notifications as any, i18n as any);
  return { service, client, notifications };
}

describe('OrderService', () => {
  it('notifies admins only for accepted orders and maps optional fields to wire defaults', async () => {
    const { service, client, notifications } = makeService({ accepted: true, orderNumber: 'ORD1' });
    await service.placeOrder(user, dto, 'vi');
    expect(client.placeOrder).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 1, terminalId: '', orderNotes: '' }),
    );
    expect(notifications.publishOrderEvent).toHaveBeenCalledWith(
      expect.objectContaining({ orderNumber: 'ORD1', username: 'alice' }),
    );
  });

  it('localizes a rejected order and does not notify', async () => {
    const { service, notifications } = makeService({ accepted: false, failureCode: 'SOLD_OUT', message: 'sold out' });
    const result = await service.placeOrder(user, dto, 'vi');
    expect(result.message).toBe('Hết vé');
    expect(notifications.publishOrderEvent).not.toHaveBeenCalled();
  });

  it("forbids reading another user's order but lets admins through", async () => {
    const { service } = makeService({}, { userId: 2 });
    await expect(service.getOrder(user, 'ORD2')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getOrder({ ...user, role: 'ADMIN' }, 'ORD2')).resolves.toEqual({ userId: 2 });
  });
});
