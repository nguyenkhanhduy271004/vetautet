import { ConfigService } from '@nestjs/config';
import { HttpStatus } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AppException } from '../i18n/app.exception.js';
import { PaymentLinksService } from '../order/payment-links.service.js';
import { TicketCodeService } from '../ticket/ticket-code.service.js';
import { CustomerEmailWorker } from './customer-email.worker.js';
import type { Mail } from './mail-sender.service.js';

const passenger = {
  passengerName: 'An <script>', passengerId: '001099123456', departureStation: 'HAN', arrivalStation: 'SGN',
  departureTime: '2027-02-01T08:05:00', seatClass: 'Ghế ngồi mềm', seatNumber: 'A7', ticketPrice: '500000.00',
};
const completed = {
  orderNumber: 'ORD1', userId: 7, ticketItemId: 5, status: 'COMPLETED', totalAmount: '1000000.00', paymentMethod: 'VNPAY',
  recipientContact: 'an@example.com', refundAmount: '', passengers: [passenger, { ...passenger, seatNumber: 'A8' }],
};

function setUp(order: Record<string, unknown>, account: () => Promise<unknown> = async () => ({ email: 'account@example.com' })) {
  const mails: Array<{ to: string; mail: Mail }> = [];
  const done = new Set<string>();
  const worker = new CustomerEmailWorker(
    /* eslint-disable @typescript-eslint/no-explicit-any */
    { enabled: true, send: vi.fn(async (to: string, mail: Mail) => void mails.push({ to, mail })) } as any,
    new TicketCodeService(new ConfigService({ TICKET_QR_SECRET: 's' })),
    {
      getOrder: async () => ({ ...completed, ...order }),
      getTicket: async () => ({ name: 'SE1 HAN-SGN' }),
      listStations: async () => ({ stations: [{ code: 'HAN', name: 'Hà Nội' }, { code: 'SGN', name: 'Sài Gòn' }] }),
    } as any,
    { getAccount: vi.fn(account) } as any,
    new PaymentLinksService(new ConfigService({ PAYMENT_RETURN_TARGETS: 'https://web.test' })),
    {
      sendOnce: async (key: string, send: () => Promise<void>) => {
        if (done.has(key)) return false;
        await send();
        done.add(key);
        return true;
      },
    } as any,
  );
  const run = (type: string, reason?: string, extra: object = {}) =>
    worker.handle({ data: { type, orderNumber: 'ORD1', reason, ...extra } } as any);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return { mails, run };
}

describe('CustomerEmailWorker', () => {
  it('mails one QR code per passenger to the address given for the order', async () => {
    const { mails, run } = setUp({});
    await run('ORDER_COMPLETED');
    const [{ to, mail }] = mails;
    expect(to).toBe('an@example.com');
    expect(mail.images).toHaveLength(2);
    expect(mail.images[0].content.subarray(1, 4).toString()).toBe('PNG');
    for (const image of mail.images) expect(mail.html).toContain(`src="cid:${image.cid}"`);
    expect(mail.html).toContain('Hà Nội → Sài Gòn');
    expect(mail.html).toContain('08:05 01/02/2027');
    expect(mail.html).toContain('https://web.test/checkout/ORD1');
  });

  it('escapes what customers typed and hides most of their ID number', async () => {
    const { mails, run } = setUp({});
    await run('ORDER_COMPLETED');
    expect(mails[0].mail.html).not.toContain('<script>');
    expect(mails[0].mail.html).not.toContain('001099123456');
  });

  it('sends an event that is delivered twice only once', async () => {
    const { mails, run } = setUp({});
    await run('ORDER_COMPLETED');
    await run('ORDER_COMPLETED');
    expect(mails).toHaveLength(1);
  });

  it('sends no tickets for an order that was returned in the meantime', async () => {
    const { mails, run } = setUp({ status: 'CANCELLED' });
    await run('ORDER_COMPLETED');
    expect(mails).toHaveLength(0);
  });

  it('falls back to the account address when the contact is a phone number', async () => {
    const { mails, run } = setUp({ recipientContact: '0901234567' });
    await run('ORDER_COMPLETED');
    expect(mails[0].to).toBe('account@example.com');
  });

  it('gives up quietly without any address, but retries when the account service is down', async () => {
    const none = setUp({ recipientContact: '' }, async () => ({ email: null }));
    await none.run('ORDER_COMPLETED');
    const deleted = setUp({ recipientContact: '' }, async () => { throw new AppException(HttpStatus.NOT_FOUND, 'x'); });
    await deleted.run('ORDER_COMPLETED');
    expect([...none.mails, ...deleted.mails]).toHaveLength(0);
    const down = setUp({ recipientContact: '' }, async () => { throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'x'); });
    await expect(down.run('ORDER_COMPLETED')).rejects.toThrow();
  });

  it('tells a customer who returned the order the fee and the refund', async () => {
    const { mails, run } = setUp({ status: 'CANCELLED', refundAmount: '900000.00' });
    await run('ORDER_CANCELLED', 'CUSTOMER_RETURN');
    expect(mails[0].mail.text).toContain('900.000 ₫ (đã trừ phí trả vé 100.000 ₫)');
    expect(mails[0].mail.text).toContain('theo yêu cầu của bạn');
    expect(mails[0].mail.images).toHaveLength(0);
  });

  it('explains an order the system had to cancel, with or without money taken', async () => {
    const refunded = setUp({ status: 'CANCELLED', refundAmount: '1000000.00' });
    await refunded.run('ORDER_CANCELLED', 'out of stock');
    expect(refunded.mails[0].mail.text).toContain('1.000.000 ₫, về nguồn');
    expect(refunded.mails[0].mail.text).not.toContain('theo yêu cầu của bạn');
    const unpaid = setUp({ status: 'CANCELLED' });
    await unpaid.run('ORDER_CANCELLED', 'declined');
    expect(unpaid.mails[0].mail.text).toContain('chưa bị trừ tiền');
    const trip = setUp({ status: 'CANCELLED', refundAmount: '1000000.00' });
    await trip.run('ORDER_CANCELLED', 'TRIP_CANCELLED');
    expect(trip.mails[0].mail.text).toContain('chuyến tàu này đã bị huỷ');
  });

  it('takes no notice of tickets returned earlier when the rest of the order is refunded', async () => {
    const { mails, run } = setUp({
      status: 'CANCELLED', totalAmount: '550000.00', refundAmount: '500000.00',
      passengers: [{ ...passenger, returnedAt: '2027-01-20T08:00:00' }, { ...passenger, seatNumber: 'A8' }],
    });
    await run('ORDER_CANCELLED', 'TRIP_CANCELLED');
    expect(mails[0].mail.text).toContain('500.000 ₫, về nguồn');
    expect(mails[0].mail.html).not.toContain('A7');
  });

  it('mails every return of an order once, with its own refund', async () => {
    const { mails, run } = setUp({});
    await run('ORDER_TICKETS_RETURNED', 'ORD1-R1', { quantity: 1, totalAmount: '450000.00' });
    await run('ORDER_TICKETS_RETURNED', 'ORD1-R1', { quantity: 1, totalAmount: '450000.00' });
    await run('ORDER_TICKETS_RETURNED', 'ORD1-R2', { quantity: 1, totalAmount: '400000.00' });
    expect(mails.map(({ mail }) => mail.text.match(/[\d.]+ ₫/)?.[0])).toEqual(['450.000 ₫', '400.000 ₫']);
  });

  it('reminds only of tickets that can still travel', async () => {
    const { mails, run } = setUp({ passengers: [{ ...passenger, returnedAt: '2027-01-20T08:00:00' }, { ...passenger, seatNumber: 'A8' }] });
    await run('ORDER_DEPARTING');
    expect(mails[0].mail.images.map((i) => i.cid)).toEqual(['ticket-2@vetautet']);
    expect(mails[0].mail.html).not.toContain('A7');
    const returned = setUp({ status: 'CANCELLED' });
    await returned.run('ORDER_DEPARTING');
    expect(returned.mails).toHaveLength(0);
  });
});
