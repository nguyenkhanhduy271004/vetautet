import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { AdminTicketController } from './admin-ticket.controller.js';
import { TicketCodeService } from './ticket-code.service.js';

const codes = new TicketCodeService(new ConfigService({ TICKET_QR_SECRET: 's3cret' }));

describe('TicketCodeService', () => {
  it('reads back its own codes', () => {
    expect(codes.read(codes.issue('ORD202612001', 2))).toEqual({ orderNumber: 'ORD202612001', passenger: 2 });
  });

  it('refuses codes that were changed, made up or signed with another secret', () => {
    const code = codes.issue('ORD202612001', 2);
    const other = new TicketCodeService(new ConfigService({ TICKET_QR_SECRET: 'other' }));
    expect(codes.read(code.replace('.2.', '.1.'))).toBeNull();
    expect(codes.read('VT1.ORD202612001.2.AAAAAAAAAAAAAAAAAAAAAA')).toBeNull();
    expect(codes.read(other.issue('ORD202612001', 2))).toBeNull();
    expect(codes.read('')).toBeNull();
  });

  it('trusts nothing without a secret', () => {
    const off = new TicketCodeService(new ConfigService({}));
    expect(off.read(off.issue('ORD1', 1))).toBeNull();
  });
});

describe('AdminTicketController', () => {
  const setUp = (failureCode = '') => {
    const orders = {
      adminCheckTicket: vi.fn().mockResolvedValue({ failureCode, orderStatus: 'COMPLETED', trainName: 'SE1', usedAt: '', passenger: { passengerName: 'An' } }),
    };
    const i18n = { t: (key: string) => key };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { orders, controller: new AdminTicketController(codes, orders as any, i18n as any) };
  };

  it('lets a valid ticket board and marks it as used only at check-in', async () => {
    const { orders, controller } = setUp();
    expect(await controller.verify(codes.issue('ORD1', 2), 'vi')).toMatchObject({ valid: true, passenger: { passengerName: 'An' } });
    expect(orders.adminCheckTicket).toHaveBeenLastCalledWith('ORD1', 2, false);
    expect(await controller.checkIn({ code: codes.issue('ORD1', 2) }, 'vi')).toMatchObject({ valid: true, reason: '' });
    expect(orders.adminCheckTicket).toHaveBeenLastCalledWith('ORD1', 2, true);
  });

  it('says why a ticket is refused', async () => {
    const { controller } = setUp('TICKET_USED');
    expect(await controller.checkIn({ code: codes.issue('ORD1', 1) }, 'vi')).toMatchObject({
      valid: false, reason: 'TICKET_USED', message: 'ticket.check.TICKET_USED',
    });
  });

  it('refuses forged codes without asking the order service', async () => {
    const { orders, controller } = setUp();
    expect(await controller.checkIn({ code: 'VT1.ORD1.1.forged' }, 'vi')).toMatchObject({ valid: false, reason: 'FORGED', passenger: null });
    expect(orders.adminCheckTicket).not.toHaveBeenCalled();
  });
});
