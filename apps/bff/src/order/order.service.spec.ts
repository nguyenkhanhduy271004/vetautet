import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { OrderService } from './order.service.js';
import { TicketCodeService } from '../ticket/ticket-code.service.js';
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
    cancelOrder: vi.fn().mockResolvedValue(placeResult),
  };
  const i18n = {
    has: vi.fn((key: string) => key === 'order.failure.SOLD_OUT'),
    t: vi.fn(() => 'Hết vé'),
  };
  const codes = new TicketCodeService(new ConfigService({ TICKET_QR_SECRET: 's' }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new OrderService(client as any, i18n as any, codes, new ConfigService({ PAYMENT_DISABLED_METHODS: disabled }));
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

  it('returns an order as the caller and explains a refusal', async () => {
    const { service, client } = makeService({ accepted: false, failureCode: 'REFUND_CHANGED' });
    await expect(service.cancelOrder(user, 'ORD1', '900000', [2], 'vi')).resolves.toMatchObject({ accepted: false, message: 'Hết vé' });
    expect(client.cancelOrder).toHaveBeenCalledWith('ORD1', 1, '900000', [2]);
  });

  it('gives every passenger a ticket code, but only while the tickets are valid', async () => {
    const passengers = [{ passengerName: 'A' }, { passengerName: 'B' }];
    const valid = await makeService({}, { userId: 1, status: 'COMPLETED', passengers }).service.getOrder(user, 'ORD1');
    expect(valid.passengers.map((p) => (p as { ticketCode?: string }).ticketCode?.slice(0, 10))).toEqual(['VT1.ORD1.1', 'VT1.ORD1.2']);
    const returned = await makeService({}, { userId: 1, status: 'CANCELLED', passengers }).service.getOrder(user, 'ORD1');
    expect(returned.passengers).toEqual(passengers);
  });

  it('gives no code to a returned ticket and keeps the numbers of the others', async () => {
    const passengers = [{ passengerName: 'A', returnedAt: '2026-12-01T08:00:00' }, { passengerName: 'B' }];
    const order = await makeService({}, { userId: 1, status: 'COMPLETED', passengers }).service.getOrder(user, 'ORD1');
    expect(order.passengers.map((p) => (p as { ticketCode?: string }).ticketCode?.slice(0, 10))).toEqual([undefined, 'VT1.ORD1.2']);
  });

  it("forbids reading another user's order but lets admins through", async () => {
    const { service } = makeService({}, { userId: 2 });
    await expect(service.getOrder(user, 'ORD2')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getOrder({ ...user, role: 'ADMIN' }, 'ORD2')).resolves.toEqual({ userId: 2 });
  });
});
