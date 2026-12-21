"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Loader2, MessageCircle, RotateCcw, SendHorizontal, X } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { ApiError, getErrorMessage } from "@/lib/api-client";
import { createConversation, getHistory, sendMessage } from "@/lib/chat-client";
import type { ChatStreamEvent } from "@/types/api";
import { cn } from "@/components/ui/cn";
import { ChatText } from "./ChatText";

interface UiMessage {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
}

const HIDDEN_PATHS = ["/login", "/register"];
const TOOL_KEYS = ["search_knowledge", "list_stations", "search_trips", "price_calendar", "my_orders", "get_order"];

const storageKey = (userId: number | string) => `vetautet.chat.conversation.${userId}`;

/** The customer support assistant: a floating button that opens a chat panel, on customer pages. */
export function ChatWidget() {
  const pathname = usePathname();
  const { user, role, isAuthenticated, isLoading } = useAuth();
  const { t } = useI18n();

  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const userId = user?.id ?? null;

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, toolLabel]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const startConversation = useCallback(async () => {
    const conversation = await createConversation();
    setConversationId(conversation.id);
    if (userId) window.localStorage.setItem(storageKey(userId), conversation.id);
    return conversation.id;
  }, [userId]);

  const onEvent = useCallback(
    (event: ChatStreamEvent) => {
      switch (event.type) {
        case "delta":
          setToolLabel(null);
          setMessages((prev) => {
            const index = prev.findIndex((m) => m.id === event.messageId);
            if (index === -1) return [...prev, { id: event.messageId, role: "assistant", text: event.text }];
            const next = [...prev];
            next[index] = { ...next[index], text: next[index].text + event.text };
            return next;
          });
          break;
        case "message":
          setMessages((prev) => {
            const index = prev.findIndex((m) => m.id === event.messageId);
            if (index === -1) return [...prev, { id: event.messageId, role: "assistant", text: event.text }];
            const next = [...prev];
            next[index] = { ...next[index], text: event.text };
            return next;
          });
          break;
        case "tool":
          if (event.status === "running") {
            const key = TOOL_KEYS.includes(event.name) ? event.name : "default";
            setToolLabel(t(`chat.tools.${key}` as MessageKey));
          } else {
            setToolLabel(null);
          }
          break;
        case "error":
          setMessages((prev) => [...prev, { id: `err-${Date.now()}`, role: "error", text: event.message }]);
          break;
        case "done":
          break;
      }
    },
    [t],
  );

  const send = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || sending) return;
      setInput("");
      setSending(true);
      setMessages((prev) => [...prev, { id: `local-${Date.now()}`, role: "user", text: question }]);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        let id = conversationId ?? (await startConversation());
        try {
          await sendMessage(id, question, onEvent, controller.signal);
        } catch (err) {
          // The conversation expired or was deleted elsewhere: continue in a new one.
          if (!(err instanceof ApiError && err.statusCode === 404)) throw err;
          id = await startConversation();
          await sendMessage(id, question, onEvent, controller.signal);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          const text = err instanceof ApiError ? getErrorMessage(err) : t("chat.error");
          setMessages((prev) => [...prev, { id: `err-${Date.now()}`, role: "error", text }]);
        }
      } finally {
        setSending(false);
        setToolLabel(null);
        abortRef.current = null;
      }
    },
    [conversationId, onEvent, sending, startConversation, t],
  );

  /** Opens the panel; the first time, restores this user's last conversation. */
  const openPanel = () => {
    setOpen(true);
    if (!userId || conversationId || loadingHistory) return;
    const saved = window.localStorage.getItem(storageKey(userId));
    if (!saved) return;
    setLoadingHistory(true);
    getHistory(saved)
      .then((history) => {
        setConversationId(saved);
        setMessages(history.map((m) => ({ id: m.id, role: m.role, text: m.text })));
      })
      // Gone or not ours any more: start fresh.
      .catch(() => window.localStorage.removeItem(storageKey(userId)))
      .finally(() => setLoadingHistory(false));
  };

  const reset = () => {
    abortRef.current?.abort();
    if (userId) window.localStorage.removeItem(storageKey(userId));
    setConversationId(null);
    setMessages([]);
    setToolLabel(null);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  if (isLoading || role === "ADMIN" || pathname.startsWith("/admin") || HIDDEN_PATHS.includes(pathname)) return null;

  const lastIsAssistantText = messages.length > 0 && messages[messages.length - 1].role === "assistant";
  const suggestions: MessageKey[] = ["chat.suggestions.refund", "chat.suggestions.trips", "chat.suggestions.orders"];

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={openPanel}
          className="fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-lg transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <MessageCircle className="h-5 w-5" strokeWidth={1.75} />
          {t("chat.open")}
        </button>
      )}

      {open && (
        <section
          aria-label={t("chat.title")}
          className="fixed inset-x-0 bottom-0 z-40 flex h-[85dvh] flex-col border-t border-border bg-surface shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:w-[400px] sm:rounded-2xl sm:border"
        >
          <header className="flex items-start gap-3 border-b border-border px-4 py-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Bot className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-foreground">{t("chat.title")}</h2>
              <p className="truncate text-xs text-muted-foreground">{t("chat.subtitle")}</p>
            </div>
            {isAuthenticated && messages.length > 0 && (
              <button
                type="button"
                onClick={reset}
                title={t("chat.newConversation")}
                aria-label={t("chat.newConversation")}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              title={t("chat.close")}
              aria-label={t("chat.close")}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </header>

          {!isAuthenticated ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <p className="text-sm text-muted-foreground">{t("chat.loginPrompt")}</p>
              <Link
                href={`/login?returnTo=${encodeURIComponent(pathname)}`}
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                {t("chat.login")}
              </Link>
            </div>
          ) : (
            <>
              <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
                {loadingHistory && (
                  <div className="flex justify-center py-6 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                )}
                {!loadingHistory && messages.length === 0 && (
                  <div className="space-y-3">
                    <Bubble role="assistant" text={t("chat.welcome")} />
                    <div className="flex flex-col items-start gap-2 pl-1">
                      {suggestions.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => void send(t(key))}
                          className="rounded-full border border-border-strong px-3 py-1.5 text-left text-xs text-foreground hover:bg-surface-hover"
                        >
                          {t(key)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => (
                  <Bubble key={m.id} role={m.role} text={m.text} />
                ))}
                {sending && (toolLabel || !lastIsAssistantText) && (
                  <p className="flex items-center gap-2 pl-1 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {toolLabel ?? t("chat.thinking")}
                  </p>
                )}
              </div>

              <form onSubmit={onSubmit} className="border-t border-border p-3">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={onKeyDown}
                    rows={1}
                    maxLength={2000}
                    placeholder={t("chat.placeholder")}
                    className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    aria-label={t("chat.send")}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{t("chat.disclaimer")}</p>
              </form>
            </>
          )}
        </section>
      )}
    </>
  );
}

function Bubble({ role, text }: { role: UiMessage["role"]; text: string }) {
  return (
    <div className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
          role === "user" && "rounded-br-md bg-primary text-primary-foreground",
          role === "assistant" && "rounded-bl-md bg-surface-hover text-foreground",
          role === "error" && "rounded-bl-md bg-danger-light text-danger",
        )}
      >
        {role === "assistant" ? <ChatText text={text} /> : <span className="whitespace-pre-wrap">{text}</span>}
      </div>
    </div>
  );
}
