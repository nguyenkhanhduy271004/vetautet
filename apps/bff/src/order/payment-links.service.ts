import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

/** The addresses a payment goes through: provider -> this gateway -> the web or mobile app that started it. */
@Injectable()
export class PaymentLinksService {
  private readonly publicApiUrl: string | undefined;
  /** Web origins ("https://host") and app schemes ("vetautet:") customers may be sent back to. */
  private readonly allowedTargets: string[];

  constructor(config: ConfigService) {
    this.publicApiUrl = config.get<string>('PUBLIC_API_URL')?.replace(/\/+$/, '') || undefined;
    this.allowedTargets = config
      .get<string>('PAYMENT_RETURN_TARGETS', 'http://localhost:3001,http://localhost:8081,vetautet:,exp:')
      .split(',')
      .map((target) => target.trim())
      .filter(Boolean);
  }

  /** Where providers call back. Without PUBLIC_API_URL (local runs): the address the client itself used. */
  callbackBaseUrl(request: Request): string {
    return this.publicApiUrl ?? `${request.protocol}://${request.get('host')}`;
  }

  /** Refuses other sites, so a payment link can never end on somebody else's page. */
  checkReturnUrl(returnUrl: string | undefined): string {
    if (!returnUrl) return '';
    if (!this.isAllowed(returnUrl)) throw new BadRequestException('payment.returnUrlNotAllowed');
    return returnUrl;
  }

  /** The page to show after the provider's page. */
  landingUrl(result?: { orderNumber: string; paid: boolean; returnUrl: string }): string {
    const web = this.allowedTargets.find((target) => target.startsWith('http')) ?? '/';
    if (!result?.orderNumber) return new URL('/orders', web).href;
    const url = new URL(result.returnUrl || new URL(`/checkout/${result.orderNumber}`, web));
    url.searchParams.set('payment', result.paid ? 'success' : 'failed');
    return url.href;
  }

  private isAllowed(returnUrl: string): boolean {
    if (!URL.canParse(returnUrl)) return false;
    const url = new URL(returnUrl);
    const target = url.protocol.startsWith('http') ? url.origin : url.protocol;
    return this.allowedTargets.includes(target);
  }
}
