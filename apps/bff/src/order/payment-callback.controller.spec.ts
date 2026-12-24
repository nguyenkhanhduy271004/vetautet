import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { PaymentCallbackController } from './payment-callback.controller.js';
import { PaymentLinksService } from './payment-links.service.js';

const config = (values: Record<string, string>) =>
  ({ get: (key: string, fallback?: string) => values[key] ?? fallback }) as unknown as ConfigService;
const links = new PaymentLinksService(config({ PAYMENT_RETURN_TARGETS: 'https://shop.test, vetautet:' }));

function controller(handle: ReturnType<typeof vi.fn>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new PaymentCallbackController({ handlePaymentCallback: handle } as any, links);
}

const result = (code: string, extra = {}) => ({ code, orderNumber: 'ORD1', paid: true, returnUrl: '', ...extra });

describe('PaymentCallbackController', () => {
  it.each([
    ['RECORDED', '00'],
    ['ALREADY_RECORDED', '02'],
    ['NOT_FOUND', '01'],
    ['INVALID_AMOUNT', '04'],
    ['INVALID_SIGNATURE', '97'],
  ])('answers a %s VNPAY IPN with %s', async (code, rspCode) => {
    const answer = await controller(vi.fn().mockResolvedValue(result(code))).vnpayIpn({ vnp_TxnRef: 'x' });
    expect(answer.RspCode).toBe(rspCode);
  });

  it('asks VNPAY to retry when the order service is down', async () => {
    const answer = await controller(vi.fn().mockRejectedValue(new Error('down'))).vnpayIpn({});
    expect(answer.RspCode).toBe('99');
  });

  it('passes MoMo numbers on as strings and refuses a bad signature', async () => {
    const handle = vi.fn().mockResolvedValueOnce(result('RECORDED')).mockResolvedValueOnce(result('INVALID_SIGNATURE'));
    await controller(handle).momoIpn({ amount: 50000, orderId: 'a', nested: {} });
    expect(handle).toHaveBeenCalledWith('momo', { amount: '50000', orderId: 'a' });
    await expect(controller(handle).momoIpn({})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sends the customer back to the app or page that started the payment', async () => {
    const back = (returnUrl: string, paid = true) =>
      controller(vi.fn().mockResolvedValue(result('RECORDED', { returnUrl, paid }))).comeBack('momo' as never, {});
    expect((await back('vetautet:///checkout/ORD1')).url).toBe('vetautet:///checkout/ORD1?payment=success');
    expect((await back('', false)).url).toBe('https://shop.test/checkout/ORD1?payment=failed');
  });
});

describe('PaymentLinksService', () => {
  it('refuses to send customers to other sites', () => {
    expect(links.checkReturnUrl('https://shop.test/checkout/1')).toBe('https://shop.test/checkout/1');
    for (const url of ['https://evil.test/', 'https://shop.test.evil.test/', 'javascript:alert(1)', '/checkout/1']) {
      expect(() => links.checkReturnUrl(url), url).toThrow(BadRequestException);
    }
  });
});
