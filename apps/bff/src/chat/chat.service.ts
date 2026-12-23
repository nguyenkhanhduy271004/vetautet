import { randomUUID } from 'node:crypto';
import { ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FinishReason, ThinkingLevel, type Content, type Part } from '@google/genai';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { GeminiService } from '../llm/gemini.service.js';
import { CHAT_FUNCTIONS, CHAT_SYSTEM_PROMPT, GUEST_CHAT_FUNCTIONS, REPLY_LANGUAGE_RULE } from './chat-assistant.definition.js';
import { ChatToolsService, ToolInputError } from './chat-tools.service.js';
import { ChatRepository, type Conversation, type StoredContent } from './chat.repository.js';

/** The person chatting; undefined for a guest who has not signed in. */
export type ChatUser = AuthenticatedUser | undefined;

/**
 * What the browser receives while a turn runs (one SSE event each). An error's message is an i18n key
 * here; the controller translates it into the caller's language.
 */
export type ChatStreamEvent =
  | { type: 'delta'; messageId: string; text: string }
  | { type: 'message'; messageId: string; text: string }
  | { type: 'tool'; callId: string; name: string; status: 'running' | 'done' | 'error' }
  | { type: 'done' }
  | { type: 'error'; code: 'refusal' | 'failed' | 'timeout'; message: string };

export interface ChatHistoryMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string | null;
}

const TURN_TIMEOUT_MS = 2 * 60_000;
/** Model calls per question: a few tool rounds, then it must answer. */
const MAX_ROUNDS = 6;
/** Earlier contents sent back to the model; older ones are dropped (they stay in the database). */
const HISTORY_CONTENTS = 30;

const BLOCKED: string[] = [
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.RECITATION,
];

/**
 * The support chatbot on Gemini with function calling. This server runs the loop: send the
 * conversation, run the tools the model asks for (knowledge graph, live trips, the user's own
 * orders), send the results back, until the model answers; the answer streams to the browser as
 * it is written. History is kept in Postgres (chat.message).
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  /** Conversations with a turn in progress on this instance: one turn at a time per conversation. */
  private readonly running = new Set<string>();

  constructor(
    private readonly config: ConfigService,
    private readonly repository: ChatRepository,
    private readonly tools: ChatToolsService,
    private readonly gemini: GeminiService,
  ) {}

  async listConversations(user: ChatUser): Promise<Conversation[]> {
    // Guests share no identity to list by; the client keeps its own conversation id.
    return user ? this.repository.listByUser(user.sub) : [];
  }

  async createConversation(user: ChatUser): Promise<Conversation> {
    return this.repository.create(randomUUID(), user?.sub ?? null, '');
  }

  async deleteConversation(user: ChatUser, id: string): Promise<void> {
    await this.owned(user, id);
    await this.repository.delete(id);
  }

  async history(user: ChatUser, id: string): Promise<ChatHistoryMessage[]> {
    await this.owned(user, id);
    return toHistory(await this.repository.messages(id));
  }

  /**
   * Runs one turn and streams it through `emit`. Throws (before emitting anything) for HTTP-level
   * problems: unknown conversation, a turn already running, chatbot not configured.
   */
  async runTurn(
    user: ChatUser,
    conversationId: string,
    question: string,
    emit: (event: ChatStreamEvent) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const conversation = await this.owned(user, conversationId);
    if (this.running.has(conversationId)) throw new ConflictException('chat.turn_in_progress');
    this.running.add(conversationId);

    const abort = new AbortController();
    const onClose = () => abort.abort();
    signal.addEventListener('abort', onClose);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, TURN_TIMEOUT_MS);

    try {
      const history = recent(await this.repository.messages(conversationId));
      const turn: Content[] = [{ role: 'user', parts: [{ text: question }] }];
      let answered = false;

      for (let round = 0; round < MAX_ROUNDS && !answered; round++) {
        const messageId = randomUUID();
        const { parts, text, finishReason } = await this.callModel(user, [...history, ...turn], abort.signal, (delta) =>
          emit({ type: 'delta', messageId, text: delta }),
        );
        turn.push({ role: 'model', parts });
        if (text) emit({ type: 'message', messageId, text });

        const calls = parts.filter((p) => p.functionCall);
        if (!calls.length) {
          if (finishReason && BLOCKED.includes(finishReason)) {
            emit({ type: 'error', code: 'refusal', message: 'chat.error.refusal' });
          } else if (!text) {
            emit({ type: 'error', code: 'failed', message: 'chat.error.no_answer' });
          } else {
            answered = true;
          }
          break;
        }
        turn.push({ role: 'user', parts: await this.runTools(calls, user, emit) });
      }

      if (!answered) {
        if (turn.length > 1 && turn[turn.length - 1].role === 'user') {
          emit({ type: 'error', code: 'failed', message: 'chat.error.too_many_steps' });
        }
        return; // an unfinished turn is not stored: the next question starts from clean history
      }
      await this.repository.append(conversationId, turn as { role: string; parts: unknown[] }[]);
      await this.repository.touch(conversationId, conversation.title ? undefined : question);
      emit({ type: 'done' });
    } catch (err) {
      if (err instanceof HttpException) throw err;
      if (timedOut) {
        emit({ type: 'error', code: 'timeout', message: 'chat.error.timeout' });
      } else if (!signal.aborted) {
        const status = (err as { status?: number }).status;
        this.logger.error(`Chat turn failed (${status ?? '-'}): ${(err as Error).message}`);
        emit({
          type: 'error',
          code: 'failed',
          message: status === 429 || status === 503 ? 'chat.error.overloaded' : 'chat.error.failed',
        });
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onClose);
      this.running.delete(conversationId);
    }
  }

  /** One streamed model call; returns the reply's parts exactly as Gemini sent them (signatures included). */
  private async callModel(
    user: ChatUser,
    contents: Content[],
    signal: AbortSignal,
    onDelta: (text: string) => void,
  ): Promise<{ parts: Part[]; text: string; finishReason?: string }> {
    const stream = await this.gemini.stream({
      contents,
      config: {
        systemInstruction: `${CHAT_SYSTEM_PROMPT}\n\n${turnContext(user)}\n\n${REPLY_LANGUAGE_RULE}`,
        tools: [{ functionDeclarations: user ? CHAT_FUNCTIONS : GUEST_CHAT_FUNCTIONS }],
        thinkingConfig: { thinkingLevel: this.thinkingLevel() },
        abortSignal: signal,
      },
    });
    const parts: Part[] = [];
    let text = '';
    let finishReason: string | undefined;
    for await (const chunk of stream) {
      const candidate = chunk.candidates?.[0];
      for (const part of candidate?.content?.parts ?? []) {
        if (part.text && !part.thought) {
          text += part.text;
          onDelta(part.text);
        }
        appendPart(parts, part);
      }
      if (candidate?.finishReason) finishReason = candidate.finishReason;
    }
    return { parts, text, finishReason };
  }

  private async runTools(calls: Part[], user: ChatUser, emit: (event: ChatStreamEvent) => void): Promise<Part[]> {
    const responses: Part[] = [];
    for (const { functionCall } of calls) {
      const name = functionCall!.name ?? '';
      const callId = functionCall!.id ?? randomUUID();
      emit({ type: 'tool', callId, name, status: 'running' });
      let response: Record<string, unknown>;
      let failed = false;
      try {
        response = { result: await this.tools.run(name, functionCall!.args ?? {}, user) };
      } catch (err) {
        failed = true;
        if (!(err instanceof ToolInputError)) this.logger.error(`Tool ${name} failed: ${(err as Error).message}`);
        response = {
          error: err instanceof ToolInputError ? err.message : 'Tool failed, the service is temporarily unavailable.',
        };
      }
      emit({ type: 'tool', callId, name, status: failed ? 'error' : 'done' });
      responses.push({ functionResponse: { id: functionCall!.id, name, response } });
    }
    return responses;
  }

  private thinkingLevel(): ThinkingLevel {
    const level = this.config.get<string>('GEMINI_THINKING_LEVEL', 'LOW').toUpperCase();
    return (Object.values(ThinkingLevel) as string[]).includes(level) ? (level as ThinkingLevel) : ThinkingLevel.LOW;
  }

  private async owned(user: ChatUser, id: string): Promise<Conversation> {
    const conversation = await this.repository.find(id);
    // Someone else's conversation looks the same as a missing one.
    if (!conversation || conversation.userId !== (user?.sub ?? null)) throw new NotFoundException('chat.conversation_not_found');
    return conversation;
  }
}

/** Streamed text arrives as many small parts: join plain text, keep anything carrying a signature apart. */
function appendPart(parts: Part[], part: Part) {
  const last = parts[parts.length - 1];
  const plainText = (p: Part) => typeof p.text === 'string' && !p.thought && Object.keys(p).every((k) => k === 'text');
  if (last && plainText(last) && plainText(part)) {
    last.text += part.text!;
  } else {
    parts.push({ ...part });
  }
}

/** The tail of the history, starting at a question (never between a tool call and its result). */
export function recent(stored: StoredContent[], max = HISTORY_CONTENTS): Content[] {
  let start = Math.max(0, stored.length - max);
  while (start < stored.length && !isQuestion(stored[start])) start++;
  return stored.slice(start).map(({ role, parts }) => ({ role, parts: parts as Part[] }));
}

function isQuestion(content: StoredContent): boolean {
  return content.role === 'user' && content.parts.some((p) => typeof p.text === 'string');
}

/** What the chat panel shows: questions and the assistant's text, not the tool traffic. */
export function toHistory(stored: StoredContent[]): ChatHistoryMessage[] {
  const messages: ChatHistoryMessage[] = [];
  stored.forEach((content, i) => {
    const text = content.parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text as string)
      .join('');
    if (!text) return;
    messages.push({ id: `m${i}`, role: content.role === 'user' ? 'user' : 'assistant', text, at: content.createdAt });
  });
  return messages;
}

/** Facts the assistant needs for "tomorrow" or "my order", added to the system instruction. */
export function turnContext(user: ChatUser, now = new Date()): string {
  const vn = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
  const who = user ? `Khách đã đăng nhập với tên ${user.username}.` : 'Khách chưa đăng nhập.';
  return `Thời điểm hiện tại (giờ Việt Nam): ${vn} (${iso}). ${who}`;
}
