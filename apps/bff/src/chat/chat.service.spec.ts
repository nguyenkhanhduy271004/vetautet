import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { GeminiService } from '../llm/gemini.service.js';
import type { ChatToolsService } from './chat-tools.service.js';
import type { ChatRepository, Conversation, StoredContent } from './chat.repository.js';
import { ChatService, recent, toHistory, turnContext, type ChatStreamEvent } from './chat.service.js';

const user = { sub: 7, username: 'an', role: 'USER' };
const conversation: Conversation = { id: 'c1', userId: 7, title: '', createdAt: '', updatedAt: '' };

/** Each element is one model call: the chunks it streams. */
function setup(calls: object[][], stored: StoredContent[] = []) {
  const repository = {
    find: vi.fn(async () => conversation),
    messages: vi.fn(async () => stored),
    append: vi.fn(async () => undefined),
    touch: vi.fn(async () => undefined),
  } as unknown as ChatRepository;
  const tools = { run: vi.fn(async () => 'Phí trả vé 10%.') } as unknown as ChatToolsService;
  const requests: any[] = [];
  const gemini = {
    stream: vi.fn(async (request: any) => {
      requests.push(structuredClone({ contents: request.contents, tools: request.config.tools[0].functionDeclarations.map((f: any) => f.name) }));
      const chunks = calls.shift() ?? [];
      return (async function* () {
        yield* chunks;
      })();
    }),
  } as unknown as GeminiService;
  const service = new ChatService({ get: (_k: string, d: unknown) => d } as never, repository, tools, gemini);
  const events: ChatStreamEvent[] = [];
  return { service, repository, tools, gemini, requests, events, emit: (e: ChatStreamEvent) => events.push(e) };
}

const chunk = (parts: object[], finishReason?: string) => ({ candidates: [{ content: { role: 'model', parts }, finishReason }] });
const signal = () => new AbortController().signal;

describe('ChatService.runTurn', () => {
  it('runs the tool the model asks for, sends the result back, streams and stores the answer', async () => {
    const call = { functionCall: { id: 'f1', name: 'search_knowledge', args: { query: 'phí trả vé' } }, thoughtSignature: 'sig' };
    const { service, tools, requests, repository, events, emit } = setup([
      [chunk([call], 'STOP')],
      [chunk([{ text: 'Phí ' }]), chunk([{ text: '10%.' }], 'STOP')],
    ]);

    await service.runTurn(user, 'c1', 'trả vé mất phí không', emit, signal());

    expect(tools.run).toHaveBeenCalledWith('search_knowledge', { query: 'phí trả vé' }, user);
    // The second call carries the tool call back unchanged (signature included) and its result.
    expect(requests[1].contents).toEqual([
      { role: 'user', parts: [{ text: 'trả vé mất phí không' }] },
      { role: 'model', parts: [call] },
      { role: 'user', parts: [{ functionResponse: { id: 'f1', name: 'search_knowledge', response: { result: 'Phí trả vé 10%.' } } }] },
    ]);
    expect(events.map((e) => e.type)).toEqual(['tool', 'tool', 'delta', 'delta', 'message', 'done']);
    expect(events[4]).toMatchObject({ type: 'message', text: 'Phí 10%.' });
    const stored = vi.mocked(repository.append).mock.calls[0][1];
    expect(stored).toHaveLength(4);
    expect(stored[3]).toEqual({ role: 'model', parts: [{ text: 'Phí 10%.' }] });
    expect(repository.touch).toHaveBeenCalledWith('c1', 'trả vé mất phí không');
  });

  it('gives the model a tool error it can read, without internals', async () => {
    const { service, tools, requests, emit } = setup([
      [chunk([{ functionCall: { id: 'f', name: 'search_trips', args: {} } }])],
      [chunk([{ text: 'Xin lỗi.' }], 'STOP')],
    ]);
    vi.mocked(tools.run).mockRejectedValueOnce(new Error('grpc down'));
    await service.runTurn(user, 'c1', 'x', emit, signal());
    const response = requests[1].contents[2].parts[0].functionResponse.response;
    expect(response.error).toBeDefined();
    expect(response.error).not.toContain('grpc');
  });

  it('reports a safety block and stores nothing', async () => {
    const { service, repository, events, emit } = setup([[chunk([], 'SAFETY')]]);
    await service.runTurn(user, 'c1', 'x', emit, signal());
    expect(events).toEqual([{ type: 'error', code: 'refusal', message: expect.any(String) }]);
    expect(repository.append).not.toHaveBeenCalled();
  });

  it('turns an overloaded model into a friendly error', async () => {
    const { service, gemini, events, emit } = setup([]);
    vi.mocked(gemini.stream).mockRejectedValueOnce(Object.assign(new Error('UNAVAILABLE'), { status: 503 }));
    await service.runTurn(user, 'c1', 'x', emit, signal());
    expect(events).toEqual([{ type: 'error', code: 'failed', message: 'chat.error.overloaded' }]);
  });

  it("hides another user's conversation and allows one turn at a time", async () => {
    const { service, repository, emit } = setup([]);
    vi.mocked(repository.find).mockResolvedValueOnce({ ...conversation, userId: 8 });
    await expect(service.runTurn(user, 'c1', 'x', emit, signal())).rejects.toBeInstanceOf(NotFoundException);
    (service as any).running.add('c1');
    await expect(service.runTurn(user, 'c1', 'x', emit, signal())).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('ChatService for guests', () => {
  const guestConversation = { ...conversation, userId: null };

  it('answers a guest in a conversation nobody owns', async () => {
    const { service, repository, requests, events, emit } = setup([[chunk([{ text: 'Chào bạn.' }], 'STOP')]]);
    vi.mocked(repository.find).mockResolvedValueOnce(guestConversation);
    await service.runTurn(undefined, 'c1', 'xin chào', emit, signal());
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(requests[0].tools).toContain('search_trips');
    expect(requests[0].tools).not.toContain('my_orders');
    expect(repository.append).toHaveBeenCalled();
  });

  it("keeps guests out of users' conversations and users out of guests'", async () => {
    const { service, repository } = setup([]);
    await expect(service.history(undefined, 'c1')).rejects.toBeInstanceOf(NotFoundException);
    vi.mocked(repository.find).mockResolvedValueOnce(guestConversation);
    await expect(service.history(user, 'c1')).rejects.toBeInstanceOf(NotFoundException);
    expect(await service.listConversations(undefined)).toEqual([]);
  });

  it('tells the model the customer is not signed in', () => {
    expect(turnContext(undefined)).toContain('chưa đăng nhập');
    expect(turnContext(user)).toContain('đăng nhập với tên an');
  });
});

describe('history helpers', () => {
  const stored: StoredContent[] = [
    { role: 'user', parts: [{ text: 'q1' }], createdAt: 't1' },
    { role: 'model', parts: [{ functionCall: { name: 'x' } }], createdAt: 't1' },
    { role: 'user', parts: [{ functionResponse: { name: 'x' } }], createdAt: 't1' },
    { role: 'model', parts: [{ text: 'a1' }], createdAt: 't1' },
    { role: 'user', parts: [{ text: 'q2' }], createdAt: 't2' },
    { role: 'model', parts: [{ text: 'a2' }], createdAt: 't2' },
  ];

  it('never starts the window between a tool call and its result', () => {
    expect(recent(stored, 5).map((c) => c.parts?.[0])).toEqual([{ text: 'q2' }, { text: 'a2' }]);
    expect(recent(stored, 10)).toHaveLength(6);
  });

  it('shows questions and answers, not the tool traffic', () => {
    expect(toHistory(stored).map((m) => `${m.role}:${m.text}`)).toEqual(['user:q1', 'assistant:a1', 'user:q2', 'assistant:a2']);
  });

  it('gives the date and time in Vietnam', () => {
    const text = turnContext(user, new Date('2026-12-31T18:30:00Z'));
    expect(text).toContain('2027-01-01');
    expect(text).toContain('01:30');
  });
});
