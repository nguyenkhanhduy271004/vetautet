import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { ApiError, errorMessage } from "@/lib/api";
import { forgetConversation, restoreConversation, sendMessage, startConversation } from "@/lib/chat";
import { colors, radius, type as typo } from "@/lib/theme";
import type { ChatStreamEvent } from "@/lib/types";
import { ChatText } from "@/components/ChatText";
import { AppBar, Loading, Row, Text } from "@/components/ui";

interface UiMessage {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
}

const TOOLS = ["search_knowledge", "list_stations", "search_trips", "price_calendar", "list_promotions", "my_orders", "get_order"] as const;

export default function AssistantScreen() {
  const { status, user } = useAuth();
  if (status === "loading") return <Loading />;
  // Remounts on login/logout, so each identity only sees its own conversation.
  const owner = user ? String(user.id) : "guest";
  return <Chat key={owner} owner={owner} signedIn={!!user} />;
}

function Chat({ owner, signedIn }: { owner: string; signedIn: boolean }) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [restoring, setRestoring] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let cancelled = false;
    void restoreConversation(owner).then((saved) => {
      if (cancelled) return;
      if (saved) {
        conversationId.current = saved.id;
        setMessages(saved.messages.map(({ id, role, text }) => ({ id, role, text })));
      }
      setRestoring(false);
    });
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [owner]);

  const add = (role: UiMessage["role"], text: string) =>
    setMessages((prev) => [...prev, { id: `${role}-${prev.length}-${Date.now()}`, role, text }]);

  const onEvent = (event: ChatStreamEvent) => {
    if (event.type === "tool") {
      setToolLabel(event.status === "running" ? t(`chat.tool.${TOOLS.find((name) => name === event.name) ?? "default"}`) : null);
    } else if (event.type === "error") {
      add("error", event.message);
    } else if (event.type !== "done") {
      // delta appends to the reply being written; message carries its final text.
      const { type, messageId, text } = event;
      setMessages((prev) =>
        prev.some((m) => m.id === messageId)
          ? prev.map((m) => (m.id === messageId ? { ...m, text: type === "delta" ? m.text + text : text } : m))
          : [...prev, { id: messageId, role: "assistant", text }],
      );
    }
  };

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || sending) return;
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    const emit = (event: ChatStreamEvent) => {
      if (!signal.aborted) onEvent(event);
    };
    const ask = async () => {
      const id = conversationId.current ?? (await startConversation(owner));
      if (signal.aborted) return;
      conversationId.current = id;
      await sendMessage(id, question, emit, signal);
    };
    setInput("");
    setSending(true);
    add("user", question);
    try {
      await ask().catch((err) => {
        // The conversation no longer exists on the server: continue in a new one.
        if (!(err instanceof ApiError && err.statusCode === 404)) throw err;
        conversationId.current = null;
        return ask();
      });
    } catch (err) {
      if (!signal.aborted) add("error", err instanceof ApiError ? errorMessage(err) : t("chat.disconnected"));
    } finally {
      // After a reset another question may already be running; leave its state alone.
      if (abort.current === controller) {
        abort.current = null;
        setSending(false);
        setToolLabel(null);
      }
    }
  };

  const reset = () => {
    abort.current?.abort();
    abort.current = null;
    conversationId.current = null;
    void forgetConversation(owner);
    setMessages([]);
    setSending(false);
    setToolLabel(null);
  };

  const canSend = !sending && !restoring && !!input.trim();
  const waiting = sending && (toolLabel !== null || messages[messages.length - 1]?.role !== "assistant");

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar
        back={false}
        title={t("chat.title")}
        subtitle={t("chat.subtitle")}
        right={
          messages.length ? (
            <Pressable onPress={reset} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("chat.new")}>
              <Ionicons name="create-outline" size={22} color="#fff" />
            </Pressable>
          ) : null
        }
      />
      {restoring ? (
        <Loading />
      ) : (
        <ScrollView
          ref={list}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 ? (
            <>
              <Bubble role="assistant" text={t("chat.welcome")} />
              {[t("chat.ask.refund"), t("chat.ask.trips"), t(signedIn ? "chat.ask.orders" : "chat.ask.luggage")].map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  onPress={() => void send(s)}
                  style={({ pressed }) => ({
                    alignSelf: "flex-start",
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.navy,
                    backgroundColor: pressed ? colors.navyLight : colors.surface,
                  })}
                >
                  <Text v="small" color={colors.navy}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
          {messages.map((m) => (
            <Bubble key={m.id} role={m.role} text={m.text} />
          ))}
          {waiting ? (
            <Row>
              <ActivityIndicator size="small" color={colors.navy} />
              <Text v="small" color={colors.text2} accessibilityLiveRegion="polite">
                {toolLabel ?? t("chat.thinking")}
              </Text>
            </Row>
          ) : null}
        </ScrollView>
      )}

      <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 12, paddingVertical: 10, gap: 8 }}>
        {signedIn ? null : (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            // No returnTo: login then goes back to this screen instead of stacking a second copy of the tabs.
            onPress={() => router.push("/login")}
          >
            <Text v="small" color={colors.text2}>
              {t("chat.askOrders")}{" "}
              <Text v="smallStrong" color={colors.vermilion}>
                {t("common.login")}
              </Text>
            </Text>
          </Pressable>
        )}
        <Row align="flex-end">
          <TextInput
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => void send(input)}
            submitBehavior="submit"
            returnKeyType="send"
            multiline
            maxLength={2000}
            placeholder={t("chat.placeholder")}
            placeholderTextColor={colors.text3}
            accessibilityLabel={t("chat.inputLabel")}
            style={[
              typo.body,
              {
                flex: 1,
                minHeight: 44,
                maxHeight: 120,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bg,
                color: colors.text,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("chat.send")}
            accessibilityState={{ disabled: !canSend, busy: sending }}
            disabled={!canSend}
            onPress={() => void send(input)}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: canSend ? colors.navy : colors.disabled }}
          >
            <Ionicons name="send" size={18} color="#fff" />
          </Pressable>
        </Row>
        <Text v="caption" color={colors.text2}>
          {t("chat.disclaimer")}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ role, text }: { role: UiMessage["role"]; text: string }) {
  const mine = role === "user";
  return (
    <View
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "88%",
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.lg,
        borderBottomRightRadius: mine ? 4 : radius.lg,
        borderBottomLeftRadius: mine ? radius.lg : 4,
        backgroundColor: mine ? colors.navy : role === "error" ? colors.dangerLight : colors.surface,
      }}
    >
      {role === "assistant" ? (
        <ChatText text={text} />
      ) : (
        <Text selectable color={mine ? "#fff" : colors.danger}>
          {text}
        </Text>
      )}
    </View>
  );
}
