import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimit, RateLimitGuard } from './rate-limit.guard.js';

class Routes {
  @RateLimit({ per: 'username', limit: 2, minutes: 10 }, { per: 'ip', limit: 3, minutes: 10 })
  login() {}
  @RateLimit({ per: 'user', limit: 1, minutes: 1 })
  order() {}
  free() {}
}
const setHeader = vi.fn();
const context = (handler: () => void, request: object) =>
  ({
    getClass: () => Routes,
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ setHeader }) }),
  }) as unknown as ExecutionContext;
const guardWith = (enabled = 'true') => new RateLimitGuard(new Reflector(), { get: () => enabled } as never);
const { login, order, free } = Routes.prototype;

describe('RateLimitGuard', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('stops guessing at one account, whatever the case, and lets it go on after the window', () => {
    const guard = guardWith();
    const as = (username: string, ip = '1.1.1.1') => () => guard.canActivate(context(login, { ip, body: { username } }));
    expect(as('An')()).toBe(true);
    expect(as('an')()).toBe(true);
    expect(as(' AN ')).toThrow(expect.objectContaining({ status: 429 }));
    expect(setHeader).toHaveBeenCalledWith('Retry-After', 600);
    expect(as('an', '2.2.2.2')()).toBe(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(as('an')()).toBe(true);
  });

  it('stops one address trying many accounts', () => {
    const guard = guardWith();
    const as = (username: string) => () => guard.canActivate(context(login, { ip: '1.1.1.1', body: { username } }));
    for (const name of ['a', 'b', 'c']) expect(as(name)()).toBe(true);
    expect(as('d')).toThrow();
  });

  it('counts signed-in users apart, and leaves other routes and a switched-off guard alone', () => {
    const guard = guardWith();
    const place = (sub: number) => () => guard.canActivate(context(order, { ip: '1.1.1.1', user: { sub } }));
    expect(place(1)()).toBe(true);
    expect(place(1)).toThrow();
    expect(place(2)()).toBe(true);
    for (let i = 0; i < 5; i++) expect(guard.canActivate(context(free, { ip: '1.1.1.1' }))).toBe(true);
    const off = guardWith('false');
    for (let i = 0; i < 5; i++) expect(off.canActivate(context(order, { ip: '1.1.1.1', user: { sub: 1 } }))).toBe(true);
  });
});
