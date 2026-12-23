import { status } from '@grpc/grpc-js';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { UserService } from './user.service.js';

function makeService(save: () => Promise<unknown>, existing: unknown = null) {
  const repository = { findOne: vi.fn().mockResolvedValue(existing), create: vi.fn((x: unknown) => x), save: vi.fn(save) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { service: new UserService(repository as any), repository };
}

const taken = { error: { code: status.ALREADY_EXISTS, message: 'user.username_taken' } };

describe('UserService.create', () => {
  it('stores a hash, never the password', async () => {
    const { service, repository } = makeService(async () => ({}));
    await service.create('alice', 'long-enough', null);
    const saved = (repository.save.mock.calls as unknown as [{ password: string }][])[0][0];
    expect(saved.password).toMatch(/^\$2b\$/);
  });

  it('refuses a taken name, also when another sign-up wins the race', async () => {
    const early = makeService(async () => ({}), { id: 1 });
    await expect(early.service.create('alice', 'long-enough', null)).rejects.toMatchObject(taken);
    expect(early.repository.save).not.toHaveBeenCalled();

    const duplicate = new QueryFailedError('INSERT', [], Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));
    const late = makeService(() => Promise.reject(duplicate));
    await expect(late.service.create('alice', 'long-enough', null)).rejects.toMatchObject(taken);
  });

  it('refuses a short password even if the caller did not check it', async () => {
    const { service } = makeService(async () => ({}));
    await expect(service.create('alice', 'short', null)).rejects.toMatchObject({ error: { code: status.INVALID_ARGUMENT } });
  });
});
