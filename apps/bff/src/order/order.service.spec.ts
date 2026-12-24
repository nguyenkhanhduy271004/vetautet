import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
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

function makeService(placeResult: Record<string, unknown>, order: Record<string, unknown> = {}, disabled = '') {
  const client = {
    placeOrder: vi.fn().mockResolvedValue(placeResult),
    payOrder: vi.fn().mockResolvedValue({ accepted: true }),
    getOrder: vi.fn().mockResolvedValue(order),
  };
  const i18n = {
    has: vi.fn((key: string) => key === 'order.failure.SOLD_OUT'),
    t: vi.fn(() => 'Hết vé'),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new OrderService(client as any, i18n as any, new ConfigService({ PAYMENT_DISABLED_METHODS: disabled }));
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

  it('refuses a payment method that is switched off, and only that one', async () => {
    const { service, client } = makeService({}, {}, 'MOMO, ');
    const checkout = { clientIp: '127.0.0.1', callbackBaseUrl: '', returnUrl: '' };
    expect(service.disabledPaymentMethods).toEqual(['MOMO']);
    await expect(service.payOrder(user, 'ORD1', { paymentMethod: 'MOMO' }, 'vi', checkout)).rejects.toBeInstanceOf(BadRequestException);
    expect(client.payOrder).not.toHaveBeenCalled();
    await expect(service.payOrder(user, 'ORD1', { paymentMethod: 'VNPAY' }, 'vi', checkout)).resolves.toEqual({ accepted: true });
  });

  it("forbids reading another user's order but lets admins through", async () => {
    const { service } = makeService({}, { userId: 2 });
    await expect(service.getOrder(user, 'ORD2')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getOrder({ ...user, role: 'ADMIN' }, 'ORD2')).resolves.toEqual({ userId: 2 });
  });
});
