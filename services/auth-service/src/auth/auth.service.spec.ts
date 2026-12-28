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
  const service = new AuthService(userService as any, jwt as any, config as any, repo as any, {} as any);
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

describe('AuthService passwords', () => {
  function setup(reset: object | null = null) {
    const user = { id: 1, username: 'an', email: 'an@example.com', role: 'USER', isActive: true, password: 'hash', createdAt: new Date(0), updatedAt: new Date(0) };
    const tokens = { update: vi.fn().mockResolvedValue({ affected: 1 }), create: vi.fn((x: unknown) => x), save: vi.fn() };
    const resets = { findOne: vi.fn().mockResolvedValue(reset), update: vi.fn().mockResolvedValue({ affected: 1 }), delete: vi.fn(), create: vi.fn((x: unknown) => x), save: vi.fn() };
    const users = { findByUsername: vi.fn().mockResolvedValue(user), findById: vi.fn().mockResolvedValue(user), verifyPassword: vi.fn().mockResolvedValue(true), assertPassword: vi.fn(), setPassword: vi.fn() };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new AuthService(users as any, { sign: () => 'access' } as any, { get: (_k: string, d: string) => d } as any, tokens as any, resets as any);
    return { service, users, user, tokens, resets };
  }

  it('hands out a token whose hash alone is stored, and nothing for an account without email', async () => {
    const { service, resets, user } = setup();
    const ticket = await service.requestPasswordReset('an');
    expect(ticket).toMatchObject({ username: 'an', email: 'an@example.com', validMinutes: 30 });
    expect(JSON.stringify(resets.save.mock.calls)).not.toContain(ticket.token);
    user.email = '';
    expect((await service.requestPasswordReset('an')).token).toBe('');
  });

  it('resets once, then signs every device out', async () => {
    const { service, users, tokens, resets } = setup({ id: 3, userId: 1, used: false, expiresAt: new Date(Date.now() + 1000) });
    await service.resetPassword('t', 'new-password');
    expect(users.setPassword).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), 'new-password');
    expect(tokens.update).toHaveBeenCalledWith({ userId: 1, revoked: false }, { revoked: true });
    resets.update.mockResolvedValue({ affected: 0 });
    await expect(service.resetPassword('t', 'new-password')).rejects.toMatchObject({ error: { message: 'auth.reset_invalid' } });
  });

  it('refuses an expired or unknown link', async () => {
    const expired = setup({ id: 3, userId: 1, used: false, expiresAt: new Date(Date.now() - 1) });
    await expect(expired.service.resetPassword('t', 'new-password')).rejects.toMatchObject({ error: { message: 'auth.reset_invalid' } });
    await expect(setup(null).service.resetPassword('t', 'new-password')).rejects.toMatchObject({ error: { message: 'auth.reset_invalid' } });
  });

  it('changes a password only with the current one', async () => {
    const { service, users } = setup();
    expect((await service.changePassword(1, 'old', 'new-password')).accessToken).toBe('access');
    users.verifyPassword.mockResolvedValue(false);
    await expect(service.changePassword(1, 'bad', 'new-password')).rejects.toMatchObject({ error: { code: status.INVALID_ARGUMENT, message: 'auth.wrong_password' } });
    expect(users.setPassword).toHaveBeenCalledTimes(1);
  });
});
