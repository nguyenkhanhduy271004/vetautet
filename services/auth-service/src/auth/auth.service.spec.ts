import { status } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

function makeService(affected: number) {
  const stored = { id: 7, userId: 1, revoked: false, expiresAt: new Date(Date.now() + 60_000) };
  const repo = {
    findOne: vi.fn().mockResolvedValue(stored),
    update: vi.fn().mockResolvedValue({ affected }),
    create: vi.fn((x: unknown) => x),
    save: vi.fn().mockResolvedValue(undefined),
  };
  const userService = { findById: vi.fn().mockResolvedValue({ id: 1, username: 'u', email: null, role: 'USER', isActive: true, password: 'hash', createdAt: new Date(0), updatedAt: new Date(0) }) };
  const jwt = { sign: vi.fn().mockReturnValue('access') };
  const config = { get: vi.fn((_k: string, d: string) => d) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new AuthService(userService as any, jwt as any, config as any, repo as any);
  return { service, repo };
}

describe('AuthService.refresh', () => {
  it('revokes with a conditional update and issues a new pair', async () => {
    const { service, repo } = makeService(1);
    const pair = await service.refresh('token');
    expect(repo.update).toHaveBeenCalledWith({ id: 7, revoked: false }, { revoked: true });
    expect(pair.accessToken).toBe('access');
    expect(pair.user).toMatchObject({ id: 1, email: '', active: true });
    expect(pair.user).not.toHaveProperty('password');
  });

  it('rejects the loser of a concurrent refresh (token already revoked by the other request)', async () => {
    const { service, repo } = makeService(0);
    await expect(service.refresh('token')).rejects.toMatchObject({ error: { code: status.UNAUTHENTICATED, message: 'auth.refresh_invalid' } });
    expect(repo.save).not.toHaveBeenCalled();
  });
});
