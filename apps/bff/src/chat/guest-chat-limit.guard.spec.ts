import type { ExecutionContext } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestChatLimitGuard } from './guest-chat-limit.guard.js';

function send() {}
const context = (ip: string, user?: object) =>
  ({ getHandler: () => send, switchToHttp: () => ({ getRequest: () => ({ ip, user }) }) }) as unknown as ExecutionContext;

describe('GuestChatLimitGuard', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('limits guests per IP until the window ends, and never signed-in users', () => {
    const guard = new GuestChatLimitGuard({ get: () => '2' } as never);
    expect(guard.canActivate(context('1.1.1.1'))).toBe(true);
    expect(guard.canActivate(context('1.1.1.1'))).toBe(true);
    expect(() => guard.canActivate(context('1.1.1.1'))).toThrow('chat.guest_limit');
    expect(guard.canActivate(context('2.2.2.2'))).toBe(true);
    expect(guard.canActivate(context('1.1.1.1', { sub: 7 }))).toBe(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(guard.canActivate(context('1.1.1.1'))).toBe(true);
  });
});
