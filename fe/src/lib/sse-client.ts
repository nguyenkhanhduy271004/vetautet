import { API_BASE_URL, getAccessToken, refreshAccessToken } from "@/lib/api-client";
import { getActiveLocale } from "@/i18n/active-locale";
import { createSseParser, type SseMessage } from "@/lib/sse-parser";

export type SseStatus = "connecting" | "open" | "reconnecting" | "closed";

export type { SseMessage };

export interface AuthedSseOptions {
  onMessage: (message: SseMessage) => void;
  onStatus?: (status: SseStatus) => void;
  /** Called when the session can't be refreshed (401 after refresh) or the role is wrong (403). */
  onAuthError?: (statusCode: number) => void;
  /** Resume point; afterwards the client tracks ids from the stream itself. */
  lastEventId?: string;
  /** The server pings every 20s; silence longer than this means a dead socket. */
  idleTimeoutMs?: number;
}

/**
 * EventSource can't send an Authorization header, so this reads the SSE stream through fetch:
 * Bearer token, Last-Event-ID resume, token refresh on 401, exponential-backoff reconnect and an
 * idle watchdog. Returns a function that closes the stream for good.
 */
export function connectAuthedSse(path: string, options: AuthedSseOptions): () => void {
  const { onMessage, onStatus, onAuthError, idleTimeoutMs = 45_000 } = options;
  let lastEventId = options.lastEventId ?? "";
  let retryMs = 3_000;
  let closed = false;
  let attempt = 0;
  let controller: AbortController | null = null;
  let wakeUp: (() => void) | null = null;

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wakeUp = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  const readStream = async (body: ReadableStream<Uint8Array>, abort: AbortController) => {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const feed = createSseParser(
      (message) => {
        if (message.id !== undefined) lastEventId = message.id;
        onMessage(message);
      },
      (ms) => (retryMs = ms),
    );
    let watchdog = setTimeout(() => abort.abort(), idleTimeoutMs);

    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        clearTimeout(watchdog);
        watchdog = setTimeout(() => abort.abort(), idleTimeoutMs);
        feed(decoder.decode(value, { stream: true }));
      }
    } finally {
      clearTimeout(watchdog);
      reader.releaseLock();
    }
  };

  const run = async () => {
    let refreshedOnce = false;
    while (!closed) {
      onStatus?.(attempt === 0 ? "connecting" : "reconnecting");
      controller = new AbortController();
      try {
        const headers: Record<string, string> = { Accept: "text/event-stream", "Accept-Language": getActiveLocale() };
        const token = getAccessToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        if (lastEventId) headers["Last-Event-ID"] = lastEventId;

        const res = await fetch(`${API_BASE_URL}${path}`, {
          headers,
          cache: "no-store",
          signal: controller.signal,
        });

        if (res.status === 401 && !refreshedOnce) {
          refreshedOnce = true;
          await refreshAccessToken(); // throws when the refresh token is gone/expired
          continue;
        }
        if (res.status === 401 || res.status === 403) {
          onAuthError?.(res.status);
          break;
        }
        if (!res.ok || !res.body) throw new Error(`SSE HTTP ${res.status}`);

        refreshedOnce = false;
        attempt = 0;
        onStatus?.("open");
        await readStream(res.body, controller);
      } catch (err) {
        if (closed) break;
        if (err instanceof Error && err.name === "ApiError") {
          onAuthError?.(401);
          break;
        }
      }
      if (closed) break;
      attempt += 1;
      onStatus?.("reconnecting");
      // Backoff with jitter so a server restart isn't followed by every admin reconnecting at once.
      const delay = Math.min(30_000, retryMs * 2 ** Math.min(attempt - 1, 4)) * (0.75 + Math.random() * 0.5);
      await sleep(delay);
    }
    onStatus?.("closed");
  };

  void run();

  return () => {
    closed = true;
    controller?.abort();
    wakeUp?.();
  };
}
