import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, apiFetchResponse } from "./api";
import { createSseParser } from "./sse-parser";
import type { ChatConversation, ChatHistoryMessage, ChatStreamEvent } from "./types";

// The last conversation is remembered per identity, so signing in or out never shows someone else's chat.
const storageKey = (owner: string) => `vetautet.chat.${owner}`;
const messagesPath = (id: string) => `/chat/conversations/${encodeURIComponent(id)}/messages`;

export async function startConversation(owner: string): Promise<string> {
  const { id } = await api.post<ChatConversation>("/chat/conversations");
  await AsyncStorage.setItem(storageKey(owner), id).catch(() => undefined);
  return id;
}

export function forgetConversation(owner: string): Promise<void> {
  return AsyncStorage.removeItem(storageKey(owner)).catch(() => undefined);
}

/** The conversation this person had open last, or null when there is none or it cannot be read. */
export async function restoreConversation(owner: string): Promise<{ id: string; messages: ChatHistoryMessage[] } | null> {
  try {
    const id = await AsyncStorage.getItem(storageKey(owner));
    return id ? { id, messages: await api.get<ChatHistoryMessage[]>(messagesPath(id)) } : null;
  } catch {
    return null;
  }
}

/**
 * Sends a question and calls `onEvent` for each streamed event until the answer is complete.
 * Rejects with ApiError on an HTTP error (404, 409, 429...).
 * Streaming needs `response.body`: Expo installs `expo/fetch` as the global fetch on devices.
 */
export async function sendMessage(
  conversationId: string,
  text: string,
  onEvent: (event: ChatStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await apiFetchResponse(messagesPath(conversationId), {
    method: "POST",
    body: JSON.stringify({ text }),
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!res.body) throw new Error("Streaming is not supported");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const feed = createSseParser(({ data }) => onEvent(JSON.parse(data) as ChatStreamEvent));
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    feed(decoder.decode(value, { stream: true }));
  }
}
