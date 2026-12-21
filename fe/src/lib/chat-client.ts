import type { ChatConversation, ChatHistoryMessage, ChatStreamEvent } from "@/types/api";
import { apiFetch, apiFetchResponse, apiGet, apiPost } from "@/lib/api-client";
import { createSseParser } from "@/lib/sse-parser";

export function listConversations() {
  return apiGet<ChatConversation[]>("/chat/conversations");
}

export function createConversation() {
  return apiPost<ChatConversation>("/chat/conversations");
}

export function getHistory(conversationId: string) {
  return apiGet<ChatHistoryMessage[]>(`/chat/conversations/${encodeURIComponent(conversationId)}/messages`);
}

export function deleteConversation(conversationId: string) {
  return apiFetch<void>(`/chat/conversations/${encodeURIComponent(conversationId)}`, { method: "DELETE" });
}

/**
 * Sends a question and calls `onEvent` for each streamed event until the answer is complete.
 * Resolves when the server closes the stream; rejects with ApiError on an HTTP error (404, 409...).
 */
export async function sendMessage(
  conversationId: string,
  text: string,
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await apiFetchResponse(`/chat/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ text }),
    headers: { Accept: "text/event-stream" },
    cache: "no-store",
    signal,
  });
  if (!res.body) return;

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const feed = createSseParser((message) => {
    try {
      onEvent(JSON.parse(message.data) as ChatStreamEvent);
    } catch {
      // A malformed frame is skipped; the final `message` event carries the full text anyway.
    }
  });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      feed(decoder.decode(value, { stream: true }));
    }
  } finally {
    reader.releaseLock();
  }
}
