import { afterEach, describe, expect, it, vi } from 'vitest';
import type { I18nRepository } from './i18n.repository.js';
import { I18nService } from './i18n.service.js';

const at = new Date('2026-12-24T00:00:00Z');

function makeService(insertMissing: () => Promise<unknown>) {
  const rows = [{ key: 'http.500', locale: 'en', value: 'Edited by an admin', updatedAt: at }];
  const repository = {
    createTable: vi.fn().mockResolvedValue(undefined),
    insertMissing,
    findAll: vi.fn().mockResolvedValue(rows),
    search: vi.fn().mockResolvedValue([...rows, { key: 'http.500', locale: 'vi', value: 'Lỗi', updatedAt: at }]),
  };
  return { service: new I18nService(repository as unknown as I18nRepository), repository };
}

describe('I18nService', () => {
  let service: I18nService | undefined;
  afterEach(() => service?.onModuleDestroy());

  it('still loads the admin-edited texts when seeding loses a race to another replica', async () => {
    ({ service } = makeService(vi.fn(() => Promise.reject(new Error('duplicate key')))));
    await service.onModuleInit();
    expect(service.t('http.500', 'en')).toBe('Edited by an admin');
  });

  it('retries the seed after a transient failure', async () => {
    const insertMissing = vi.fn().mockRejectedValueOnce(new Error('duplicate key')).mockResolvedValueOnce(undefined);
    ({ service } = makeService(insertMissing));
    await service.onModuleInit();
    expect(insertMissing).toHaveBeenCalledTimes(2);
  });

  it('groups the languages of a key into one row', async () => {
    ({ service } = makeService(vi.fn()));
    await expect(service.list('500')).resolves.toEqual([
      { key: 'http.500', vi: 'Lỗi', en: 'Edited by an admin', updatedAt: at.toISOString() },
    ]);
  });
});
