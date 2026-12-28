import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIX = 'VT1';

/**
 * What a ticket's QR code says: which order and which passenger of it, signed so nobody can make one up.
 * It carries no personal data. Whether the ticket is still valid is the order's business, not the code's.
 */
@Injectable()
export class TicketCodeService {
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.get<string>('TICKET_QR_SECRET', '');
  }

  get enabled(): boolean {
    return this.secret !== '';
  }

  /** @param passenger position in the order, from 1 */
  issue(orderNumber: string, passenger: number): string {
    const payload = `${PREFIX}.${orderNumber}.${passenger}`;
    return `${payload}.${this.sign(payload)}`;
  }

  /** Null when the code was not issued here. */
  read(code: string): { orderNumber: string; passenger: number } | null {
    if (!this.enabled) return null;
    const match = /^(VT1\.([A-Z0-9]+)\.(\d{1,3}))\.([\w-]+)$/.exec(code);
    if (!match) return null;
    const expected = Buffer.from(this.sign(match[1]));
    const given = Buffer.from(match[4]);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    return { orderNumber: match[2], passenger: Number(match[3]) };
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('base64url').slice(0, 22);
  }
}
