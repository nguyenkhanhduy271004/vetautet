import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import type { I18nMessage } from './entities/i18n-message.entity.js';
import { I18nService } from './i18n.service.js';

function makeService(execute: () => Promise<unknown>) {
  const repository = {
    createQueryBuilder: () => ({
      insert: () => ({ into: () => ({ values: () => ({ orIgnore: () => ({ updateEntity: () => ({ execute }) }) }) }) }),
    }),
    find: vi.fn().mockResolvedValue([{ key: 'http.500', locale: 'en', value: 'Edited by an admin' }]),
  };
  return { service: new I18nService(repository as unknown as Repository<I18nMessage>), repository };
}

describe('I18nService startup', () => {
  let service: I18nService | undefined;
  afterEach(() => service?.onModuleDestroy());

  it('still loads the admin-edited texts when seeding loses a deadlock to another replica', async () => {
    const deadlock = () => Promise.reject(new Error('Deadlock found when trying to get lock'));
    ({ service } = makeService(vi.fn(deadlock)));

    await service.onModuleInit();

    expect(service.t('http.500', 'en')).toBe('Edited by an admin');
  });

  it('retries the seed after a transient failure', async () => {
    const execute = vi.fn()
      .mockRejectedValueOnce(new Error('Deadlock found when trying to get lock'))
      .mockResolvedValueOnce({});
    ({ service } = makeService(execute));

    await service.onModuleInit();

    expect(execute).toHaveBeenCalledTimes(2);
  });
});
