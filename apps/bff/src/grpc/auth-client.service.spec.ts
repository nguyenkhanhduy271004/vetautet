import { status } from '@grpc/grpc-js';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthClientService } from './auth-client.service.js';

function makeClient(methods: Record<string, unknown>) {
  const client = { getService: () => methods };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new AuthClientService(client as any, { get: () => 'token' } as any);
  service.onModuleInit();
  return service;
}

const failing = (code: status, details: string) => () => throwError(() => Object.assign(new Error(details), { code, details }));

describe('AuthClientService', () => {
  it('turns an error of auth-service into the same HTTP answer as before the split', async () => {
    const service = makeClient({
      login: failing(status.UNAUTHENTICATED, 'auth.invalid_credentials'),
      register: failing(status.ALREADY_EXISTS, 'user.username_taken'),
      getAccount: failing(status.UNAVAILABLE, 'connect ECONNREFUSED 10.0.0.1:50051'),
    });
    await expect(service.login('a', 'b')).rejects.toMatchObject({ status: 401, response: { code: 'auth.invalid_credentials' } });
    await expect(service.register('alice', 'b')).rejects.toMatchObject({
      status: 400,
      response: { code: 'user.username_taken', args: { username: 'alice' } },
    });
    await expect(service.getAccount(1)).rejects.toMatchObject({ status: 503, response: { code: 'auth.unavailable' } });
  });

  it('shows missing values as null and keeps the field names of the REST API', async () => {
    const wire = { id: 1, username: 'a', email: '', role: 'USER', active: true, avatarPath: '', createdAt: 'c', updatedAt: 'u' };
    await expect(makeClient({ getAccount: () => of(wire) }).getAccount(1)).resolves.toEqual({
      id: 1, username: 'a', email: null, role: 'USER', isActive: true, avatarPath: null, createdAt: 'c', updatedAt: 'u',
    });
  });

  it('asks for each username once and leaves out deleted accounts', async () => {
    const getUsersByIds = vi.fn(() => of({ users: [{ id: 7, username: 'alice', found: true }, { id: 8, username: '', found: false }] }));
    const names = await makeClient({ getUsersByIds }).findUsernames([7, 8, 7]);
    expect(getUsersByIds).toHaveBeenCalledWith({ userIds: [7, 8] });
    expect([...names]).toEqual([[7, 'alice']]);
  });
});
