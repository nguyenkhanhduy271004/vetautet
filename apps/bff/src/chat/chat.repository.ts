import { Inject, Injectable, Logger, OnModuleInit, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { notifyDatabaseUrl } from '../notification/pg-pool.provider.js';

export const CHAT_PG_POOL = Symbol('CHAT_PG_POOL');

export const chatPoolProvider: Provider = {
  provide: CHAT_PG_POOL,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const pool = new pg.Pool({ connectionString: notifyDatabaseUrl(config), max: 4 });
    pool.on('error', (err) => new Logger('ChatPgPool').error(`Idle client error: ${err.message}`));
    return pool;
  },
};

export interface Conversation {
  id: string;
  /** null: started by a guest who was not signed in. */
  userId: number | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

/** One stored turn: a Gemini `Content` (user text, model reply/tool calls, or tool results). */
export interface StoredContent {
  role: 'user' | 'model';
  parts: Record<string, unknown>[];
  createdAt: string;
}

/**
 * Conversations and their full history. The history is stored exactly as Gemini returned it
 * (including thought signatures on tool calls, which Gemini requires back on the next request).
 */
@Injectable()
export class ChatRepository implements OnModuleInit {
  constructor(@Inject(CHAT_PG_POOL) private readonly pool: pg.Pool) {}

  async onModuleInit() {
    await this.pool
      .query(
        `CREATE SCHEMA IF NOT EXISTS chat;
         CREATE TABLE IF NOT EXISTS chat.conversation (
           id         text PRIMARY KEY,
           user_id    bigint,
           title      text NOT NULL,
           created_at timestamptz NOT NULL DEFAULT now(),
           updated_at timestamptz NOT NULL DEFAULT now()
         );
         -- Databases created before guests could chat still have the NOT NULL.
         ALTER TABLE chat.conversation ALTER COLUMN user_id DROP NOT NULL;
         CREATE INDEX IF NOT EXISTS conversation_user_idx ON chat.conversation (user_id, updated_at DESC);
         CREATE TABLE IF NOT EXISTS chat.message (
           id              bigserial PRIMARY KEY,
           conversation_id text NOT NULL REFERENCES chat.conversation(id) ON DELETE CASCADE,
           role            text NOT NULL,
           parts           jsonb NOT NULL,
           created_at      timestamptz NOT NULL DEFAULT now()
         );
         CREATE INDEX IF NOT EXISTS message_conversation_idx ON chat.message (conversation_id, id);`,
      )
      .catch((err: Error) => new Logger(ChatRepository.name).error(`Chat schema not created: ${err.message}`));
  }

  async create(id: string, userId: number | null, title: string): Promise<Conversation> {
    const { rows } = await this.pool.query(
      'INSERT INTO chat.conversation (id, user_id, title) VALUES ($1, $2, $3) RETURNING *',
      [id, userId, title],
    );
    return toConversation(rows[0]);
  }

  async find(id: string): Promise<Conversation | null> {
    const { rows } = await this.pool.query('SELECT * FROM chat.conversation WHERE id = $1', [id]);
    return rows[0] ? toConversation(rows[0]) : null;
  }

  async listByUser(userId: number, limit = 30): Promise<Conversation[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM chat.conversation WHERE user_id = $1 ORDER BY updated_at DESC LIMIT $2',
      [userId, limit],
    );
    return rows.map(toConversation);
  }

  /** Bumps the conversation to the top; names it after its first question. */
  async touch(id: string, firstQuestion?: string): Promise<void> {
    await this.pool.query(
      `UPDATE chat.conversation
       SET updated_at = now(), title = CASE WHEN title = '' AND $2::text IS NOT NULL THEN $2 ELSE title END
       WHERE id = $1`,
      [id, firstQuestion ? firstQuestion.slice(0, 80) : null],
    );
  }

  async messages(conversationId: string): Promise<StoredContent[]> {
    const { rows } = await this.pool.query(
      'SELECT role, parts, created_at FROM chat.message WHERE conversation_id = $1 ORDER BY id',
      [conversationId],
    );
    return rows.map((r) => ({ role: r.role, parts: r.parts, createdAt: (r.created_at as Date).toISOString() }));
  }

  /** Appends one turn's contents (question, tool rounds, answer) in order, atomically. */
  async append(conversationId: string, contents: { role: string; parts: unknown[] }[]): Promise<void> {
    if (!contents.length) return;
    const values: unknown[] = [];
    const rows = contents.map((c, i) => {
      values.push(conversationId, c.role, JSON.stringify(c.parts));
      return `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3}::jsonb)`;
    });
    await this.pool.query(`INSERT INTO chat.message (conversation_id, role, parts) VALUES ${rows.join(', ')}`, values);
  }

  async delete(id: string): Promise<void> {
    await this.pool.query('DELETE FROM chat.conversation WHERE id = $1', [id]);
  }
}

function toConversation(row: Record<string, unknown>): Conversation {
  return {
    id: row.id as string,
    userId: row.user_id === null ? null : Number(row.user_id),
    title: row.title as string,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}
