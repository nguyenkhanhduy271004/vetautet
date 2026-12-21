import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { I18nMessage } from './entities/i18n-message.entity.js';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './i18n.constants.js';
import { I18N_SEED } from './i18n.seed.js';

export type I18nArgs = Record<string, string | number | null | undefined>;

export interface I18nMessageRow {
  key: string;
  vi: string | null;
  en: string | null;
  updatedAt: string | null;
}

const RELOAD_INTERVAL_MS = 60_000;

/**
 * Translations live in the i18n_message table and are served from an in-memory cache, so
 * translating an error costs no query. The cache starts from the seed (works even if the DB is
 * down), is reloaded every minute (edits on another replica show up) and right after local edits.
 */
@Injectable()
export class I18nService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(I18nService.name);
  private cache = new Map<Locale, Map<string, string>>();
  private timer: NodeJS.Timeout | null = null;

  constructor(@InjectRepository(I18nMessage) private readonly repository: Repository<I18nMessage>) {
    this.cache = this.fromSeed();
  }

  async onModuleInit() {
    // Seeding and loading are independent: replicas starting together (pm2 cluster) race on the
    // INSERT IGNORE and MySQL may pick one as a deadlock victim. That must not also skip the
    // load, or the replica serves built-in texts and ignores every admin edit until the next reload.
    await this.seedWithRetry();
    try {
      await this.reload();
    } catch (err) {
      this.logger.error(`i18n load failed, using built-in defaults until the next reload: ${(err as Error).message}`);
    }
    this.timer = setInterval(() => void this.reload().catch(() => undefined), RELOAD_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  has(key: string): boolean {
    return this.cache.get(DEFAULT_LOCALE)?.has(key) ?? false;
  }

  /** Translates key into locale, falling back to the default locale, then to the key itself. */
  t(key: string, locale: Locale, args?: I18nArgs): string {
    const template = this.cache.get(locale)?.get(key) ?? this.cache.get(DEFAULT_LOCALE)?.get(key) ?? key;
    if (!args) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      args[name] !== undefined && args[name] !== null ? String(args[name]) : match,
    );
  }

  private async seedWithRetry(attempts = 3): Promise<void> {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.seed();
        return;
      } catch (err) {
        if (attempt === attempts) {
          this.logger.warn(`i18n seed skipped (another replica likely seeded it): ${(err as Error).message}`);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 400));
      }
    }
  }

  /** Inserts the seed rows that are missing; never touches rows that already exist. */
  async seed(): Promise<void> {
    const rows = Object.entries(I18N_SEED).flatMap(([key, values]) =>
      SUPPORTED_LOCALES.map((locale) => ({ key, locale, value: values[locale] })),
    );
    await this.repository.createQueryBuilder().insert().into(I18nMessage).values(rows).orIgnore()
      // INSERT IGNORE skips existing rows, so the generated ids cannot be mapped back onto `rows`;
      // without this TypeORM throws after the insert already succeeded.
      .updateEntity(false)
      .execute();
  }

  async reload(): Promise<number> {
    const rows = await this.repository.find();
    const next = this.fromSeed();
    for (const row of rows) next.get(row.locale as Locale)?.set(row.key, row.value);
    this.cache = next;
    return rows.length;
  }

  async list(q?: string): Promise<I18nMessageRow[]> {
    const where = q ? [{ key: Like(`%${q}%`) }, { value: Like(`%${q}%`) }] : undefined;
    const matches = await this.repository.find({ where, order: { key: 'ASC' } });
    const keys = [...new Set(matches.map((m) => m.key))];
    if (!keys.length) return [];
    const rows = q ? await this.repository.find({ where: keys.map((key) => ({ key })) }) : matches;
    const byKey = new Map<string, I18nMessageRow>();
    for (const key of keys) byKey.set(key, { key, vi: null, en: null, updatedAt: null });
    for (const row of rows) {
      const item = byKey.get(row.key);
      if (!item) continue;
      if (row.locale === 'vi' || row.locale === 'en') item[row.locale] = row.value;
      const at = row.updatedAt?.toISOString() ?? null;
      if (at && (!item.updatedAt || at > item.updatedAt)) item.updatedAt = at;
    }
    return [...byKey.values()];
  }

  async upsert(key: string, values: Partial<Record<Locale, string>>): Promise<I18nMessageRow> {
    const rows = SUPPORTED_LOCALES.filter((l) => values[l] !== undefined).map((locale) => ({
      key,
      locale,
      value: values[locale] as string,
    }));
    if (rows.length) await this.repository.upsert(rows, ['key', 'locale']);
    await this.reload();
    const [row] = await this.list(key).then((items) => items.filter((i) => i.key === key));
    return row ?? { key, vi: null, en: null, updatedAt: null };
  }

  private fromSeed(): Map<Locale, Map<string, string>> {
    const cache = new Map<Locale, Map<string, string>>(SUPPORTED_LOCALES.map((l) => [l, new Map()]));
    for (const [key, values] of Object.entries(I18N_SEED)) {
      for (const locale of SUPPORTED_LOCALES) cache.get(locale)!.set(key, values[locale]);
    }
    return cache;
  }
}
