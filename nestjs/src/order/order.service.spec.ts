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
  const i18n = {
    has: vi.fn((key: string) => key === 'order.failure.SOLD_OUT'),
    t: vi.fn(() => 'Hết vé'),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new OrderService(client as any, i18n as any);
  return { service, client };
}

describe('OrderService', () => {
  it('forwards the caller as the order owner and maps optional fields to wire defaults', async () => {
    const { service, client } = makeService({ accepted: true, orderNumber: 'ORD1' });
    await service.placeOrder(user, dto, 'vi');
    expect(client.placeOrder).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 1, terminalId: '', orderNotes: '' }),
    );
  });

  it('localizes a rejected order', async () => {
    const { service } = makeService({ accepted: false, failureCode: 'SOLD_OUT', message: 'sold out' });
    const result = await service.placeOrder(user, dto, 'vi');
    expect(result.message).toBe('Hết vé');
  });

  it("forbids reading another user's order but lets admins through", async () => {
    const { service } = makeService({}, { userId: 2 });
    await expect(service.getOrder(user, 'ORD2')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getOrder({ ...user, role: 'ADMIN' }, 'ORD2')).resolves.toEqual({ userId: 2 });
  });
});
