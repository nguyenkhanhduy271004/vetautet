import { Inject, Injectable, OnModuleDestroy, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { notifyDatabaseUrl } from '../notification/pg-pool.provider.js';

const I18N_PG_POOL = Symbol('I18N_PG_POOL');

export const i18nPgPoolProvider: Provider = {
  provide: I18N_PG_POOL,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const pool = new pg.Pool({ connectionString: notifyDatabaseUrl(config), max: 2 });
    pool.on('error', () => undefined); // a dropped idle connection is replaced on the next query
    return pool;
  },
};

/** One translated string: (key, locale) is unique. Admins can edit values at runtime. */
export interface I18nMessage {
  key: string;
  locale: string;
  value: string;
  updatedAt: Date;
}

const COLUMNS = 'msg_key AS key, locale, value, updated_at AS "updatedAt"';

@Injectable()
export class I18nRepository implements OnModuleDestroy {
  constructor(@Inject(I18N_PG_POOL) private readonly pool: pg.Pool) {}

  async onModuleDestroy() {
    await this.pool.end();
  }

  async createTable(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS i18n_message (
        msg_key    text NOT NULL,
        locale     text NOT NULL,
        value      text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (msg_key, locale)
      )`);
  }

  /** Adds the rows that are missing and leaves the others alone. */
  async insertMissing(rows: Pick<I18nMessage, 'key' | 'locale' | 'value'>[]): Promise<void> {
    await this.write(rows, 'DO NOTHING');
  }

  async upsert(rows: Pick<I18nMessage, 'key' | 'locale' | 'value'>[]): Promise<void> {
    await this.write(rows, 'DO UPDATE SET value = EXCLUDED.value, updated_at = now()');
  }

  async findAll(): Promise<I18nMessage[]> {
    return (await this.pool.query<I18nMessage>(`SELECT ${COLUMNS} FROM i18n_message ORDER BY msg_key`)).rows;
  }

  /** Every language of each key whose name or text contains `q`, whatever the case. */
  async search(q: string): Promise<I18nMessage[]> {
    const { rows } = await this.pool.query<I18nMessage>(
      `SELECT ${COLUMNS} FROM i18n_message
        WHERE msg_key IN (SELECT msg_key FROM i18n_message
                           WHERE strpos(lower(msg_key), lower($1)) > 0 OR strpos(lower(value), lower($1)) > 0)
        ORDER BY msg_key`,
      [q],
    );
    return rows;
  }

  private async write(rows: Pick<I18nMessage, 'key' | 'locale' | 'value'>[], onConflict: string): Promise<void> {
    if (rows.length === 0) return;
    await this.pool.query(
      `INSERT INTO i18n_message (msg_key, locale, value)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
       ON CONFLICT (msg_key, locale) ${onConflict}`,
      [rows.map((r) => r.key), rows.map((r) => r.locale), rows.map((r) => r.value)],
    );
  }
}
