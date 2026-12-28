import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { FixedWindow } from '../rate-limit/fixed-window.js';

const WINDOW_MS = 10 * 60_000;
const DEFAULT_LIMIT = 30;

/**
 * Caps how many requests one IP may make to a route as a guest: every question costs Gemini quota and
 * needs no account. Signed-in users are not limited. Counts are per instance and reset on restart.
 * The default is generous because phones on a mobile network often share one public IP.
 */
@Injectable()
export class GuestChatLimitGuard implements CanActivate {
  private readonly windows = new FixedWindow();

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    if (request.user) return true;

    const limit = Number(this.config.get('CHAT_GUEST_LIMIT', DEFAULT_LIMIT));
    if (this.windows.hit(`${context.getHandler().name}:${request.ip}`, limit, WINDOW_MS) > 0) {
      throw new HttpException('chat.guest_limit', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
