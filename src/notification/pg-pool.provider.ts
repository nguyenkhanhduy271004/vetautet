import { Logger, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { PG_POOL } from './notification.constants.js';

export function notifyDatabaseUrl(config: ConfigService): string {
  return config.get<string>(
    'NOTIFY_DATABASE_URL',
    'postgres://vetautet:vetautet@localhost:5433/vetautet_notify',
  );
}

// Plain pg pool for the notification table (separate from TypeORM, which talks to mysql-auth).
export const pgPoolProvider: Provider = {
  provide: PG_POOL,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const pool = new pg.Pool({ connectionString: notifyDatabaseUrl(config), max: 5 });
    pool.on('error', (err) => new Logger('NotifyPgPool').error(`Idle client error: ${err.message}`));
    return pool;
  },
};
