import { Metadata } from '@grpc/grpc-js';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AdminTokenGuard } from './admin-token.guard.js';

function check(configured: string, sent?: string) {
  const metadata = new Metadata();
  if (sent !== undefined) metadata.set('x-admin-token', sent);
  const context = { switchToRpc: () => ({ getContext: () => metadata }) } as unknown as ExecutionContext;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return () => new AdminTokenGuard({ get: () => configured } as any).canActivate(context);
}

describe('AdminTokenGuard', () => {
  it('passes only the configured token', () => {
    expect(check('secret', 'secret')()).toBe(true);
    expect(check('secret', 'wrong')).toThrow();
    expect(check('secret')).toThrow();
  });

  it('lets nobody in when no token is configured', () => {
    expect(check('', '')).toThrow();
    expect(check('')).toThrow();
  });
});
