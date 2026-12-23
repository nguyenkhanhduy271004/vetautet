import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OptionalAuth } from '../decorators/optional-auth.decorator.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

class Routes {
  @OptionalAuth()
  optional() {}
  protected() {}
}

const context = (handler: () => void, authorization?: string) =>
  ({
    getHandler: () => handler,
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
  }) as unknown as ExecutionContext;

describe('JwtAuthGuard with @OptionalAuth', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lets a request without a token through, but still checks a token that is sent', () => {
    const verify = vi.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockReturnValue(false);
    const guard = new JwtAuthGuard(new Reflector());
    const routes = new Routes();

    expect(guard.canActivate(context(routes.optional))).toBe(true);
    expect(verify).not.toHaveBeenCalled();
    expect(guard.canActivate(context(routes.optional, 'Bearer expired'))).toBe(false);
    expect(guard.canActivate(context(routes.protected))).toBe(false);
    expect(verify).toHaveBeenCalledTimes(2);
  });
});
