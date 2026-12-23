import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

const WINDOW_MS = 10 * 60_000;
const DEFAULT_LIMIT = 30;
const SWEEP_AT = 10_000;

/**
 * Caps how many requests one IP may make to a route as a guest: every question costs Gemini quota and
 * needs no account. Signed-in users are not limited. Counts are per instance and reset on restart.
 * The default is generous because phones on a mobile network often share one public IP.
 */
@Injectable()
export class GuestChatLimitGuard implements CanActivate {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    if (request.user) return true;

    const now = Date.now();
    if (this.windows.size >= SWEEP_AT) {
      for (const [key, w] of this.windows) if (w.resetAt <= now) this.windows.delete(key);
    }
    const key = `${context.getHandler().name}:${request.ip}`;
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + WINDOW_MS };
      this.windows.set(key, window);
    }
    if (window.count >= Number(this.config.get('CHAT_GUEST_LIMIT', DEFAULT_LIMIT))) {
      throw new HttpException('chat.guest_limit', HttpStatus.TOO_MANY_REQUESTS);
    }
    window.count++;
    return true;
  }
}
