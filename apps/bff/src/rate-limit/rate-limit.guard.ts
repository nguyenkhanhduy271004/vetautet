import { CanActivate, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { AppException } from '../i18n/app.exception.js';
import { FixedWindow } from './fixed-window.js';

export interface RateLimitRule {
  /** ip = one address; user = the signed-in account; username = the account named in the body, from one address. */
  per: 'ip' | 'user' | 'username';
  limit: number;
  minutes: number;
}

const RATE_LIMIT_KEY = 'rateLimit';

/**
 * Caps how often a route may be called. Per-IP limits are generous because phones on a mobile network
 * often share one address. "username" is tied to the address too: otherwise anyone could lock an account
 * out by guessing at it from elsewhere.
 */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_KEY, rules);

/** Global, after the JWT guard, so request.user is known. RATE_LIMIT_ENABLED=false turns it off for load tests. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly windows = new FixedWindow();
  private readonly enabled: boolean;

  constructor(
    private readonly reflector: Reflector,
    config: ConfigService,
  ) {
    this.enabled = config.get<string>('RATE_LIMIT_ENABLED', 'true') !== 'false';
  }

  canActivate(context: ExecutionContext): boolean {
    const rules = this.reflector.get<RateLimitRule[] | undefined>(RATE_LIMIT_KEY, context.getHandler());
    if (!rules || !this.enabled) return true;
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    for (const rule of rules) {
      const wait = this.windows.hit(`${route}:${rule.per}:${subject(rule, request)}`, rule.limit, rule.minutes * 60_000);
      if (wait > 0) {
        context.switchToHttp().getResponse<Response>().setHeader('Retry-After', wait);
        throw new AppException(HttpStatus.TOO_MANY_REQUESTS, 'rate_limited', { minutes: Math.ceil(wait / 60) });
      }
    }
    return true;
  }
}

function subject(rule: RateLimitRule, request: Request & { user?: AuthenticatedUser }): string {
  if (rule.per === 'user' && request.user) return String(request.user.sub);
  if (rule.per === 'username') {
    const username = (request.body as { username?: unknown } | undefined)?.username;
    return `${request.ip}:${String(username ?? '').trim().toLowerCase().slice(0, 100)}`;
  }
  return String(request.ip);
}
