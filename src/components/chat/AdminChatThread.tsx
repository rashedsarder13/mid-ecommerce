"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Lock, LockOpen, Phone, Trash2 } from "lucide-react";
import { confirmDialog } from "@/lib/store/dialog";
import {
  adminChat,
  AdminChatError,
  useSessionGuard,
  type AdminConversation,
  type ConversationDetail,
} from "@/components/chat/admin-api";
import { UNREAD_REFRESH_EVENT } from "@/components/chat/chat-alerts";
import {
  fromServer,
  initials,
  lastServerId,
  mergeServerMessages,
  resolvePending,
  telHref,
  type ChatMessage,
  type ThreadMessage,
} from "@/components/chat/chat-utils";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatMessageList } from "@/components/chat/ChatMessageList";
import { usePoller } from "@/components/chat/use-poller";

/** Staff see times in the store's time zone, like the rest of the admin. */
export const ADMIN_TIME_ZONE = "Asia/Dhaka";
const POLL_MS = 4_000;
const REPLY_MAX = 2_000;

const QUICK_REPLIES = [
  "Thanks for reaching out! Let me check that for you.",
  "Your order is confirmed and will be delivered in 2–4 days.",
  "Delivery is ৳80 inside Dhaka and ৳120 outside Dhaka.",
  "Is there anything else I can help you with?",
];

/** The sidebar badge re-checks right away (opening a conversation marks it read). */
const refreshUnread = () => window.dispatchEvent(new Event(UNREAD_REFRESH_EVENT));

/** Phones keep the keyboard closed until the reply box is tapped. */
const isDesktopNow = () => window.matchMedia("(min-width: 1024px)").matches;

type Props = {
  id: string;
  /** The conversation as the list knows it (shown in the header until the thread loads). */
  summary: AdminConversation | null;
  onBack: () => void;
  /** The thread loaded or polled: keep the list row in sync. */
  onChange: (conversation: AdminConversation) => void;
  /** Something changed server-side (reply, status): refresh the list now. */
  onActivity: () => void;
  onDeleted: (id: string) => void;
};

/** One conversation: header, messages (polled every 4 s while the tab is visible) and the reply box. */
export function AdminChatThread({ id, summary, onBack, onChange, onActivity, onDeleted }: Props) {
  const guard = useSessionGuard();
  const [conversation, setConversation] = useState<AdminConversation | null>(summary);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [nowMs, setNowMs] = useState(0);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const loadedRef = useRef(false);
  const lastIdRef = useRef(0);
  const localSeq = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const task = useCallback(async (): Promise<boolean> => {
    try {
      if (!loadedRef.current) {
        const { data } = await adminChat<ConversationDetail>(`/conversations/${id}`);
        const thread = data.messages.map(fromServer);
        loadedRef.current = true;
        lastIdRef.current = lastServerId(thread);
        setMessages(thread);
        setConversation(data.conversation);
        onChange(data.conversation);
        setLoad("ready");
        refreshUnread(); // opening a conversation marks it read
      } else {
        const { data } = await adminChat<ConversationDetail>(`/conversations/${id}/messages`, { query: { after: lastIdRef.current } });
        if (data.messages.length > 0) {
          lastIdRef.current = Math.max(lastIdRef.current, ...data.messages.map((m) => m.id));
          setMessages((prev) => mergeServerMessages(prev, data.messages));
          refreshUnread();
        }
        setConversation(data.conversation);
        onChange(data.conversation);
      }
      setNowMs(Date.now());
      return true;
    } catch (err) {
      if (guard(err)) return true;
      if (err instanceof AdminChatError && err.status === 404) {
        onDeleted(id); // deleted elsewhere
        return true;
      }
      if (!loadedRef.current) setLoad("error");
      return false;
    }
  }, [id, guard, onChange, onDeleted]);

  const pollNow = usePoller(task, { intervalMs: POLL_MS, enabled: true, immediate: true });

  /* -------------------------------- replying -------------------------------- */

  const markFailed = (key: string, error: string) =>
    setMessages((prev) => prev.map((m) => (m.key === key ? { ...m, state: "failed", error } : m)));

  const sendReply = async (body: string, retryKey?: string) => {
    const key = retryKey ?? `local-${++localSeq.current}`;
    setMessages((prev) =>
      retryKey
        ? prev.map((m) => (m.key === key ? { ...m, state: "sending", error: undefined } : m))
        : [...prev, { key, id: null, sender: "admin", body, createdAt: new Date().toISOString(), state: "sending" }]
    );
    setNowMs(Date.now());
    try {
      const { data } = await adminChat<ChatMessage>(`/conversations/${id}/messages`, { method: "POST", body: { body } });
      // The cursor stays where the poll left it so a customer message written just before this reply still arrives.
      setMessages((prev) => resolvePending(prev, key, data));
      setConversation((c) => (c ? { ...c, status: "open", lastMessagePreview: body, lastSender: "admin" } : c));
      onActivity();
    } catch (err) {
      if (guard(err)) return;
      markFailed(key, err instanceof Error ? err.message : "Couldn't send this reply.");
    }
  };

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    void sendReply(body);
  };

  const insertQuickReply = (text: string) => {
    setDraft((current) => (current.trim() ? `${current.trimEnd()} ${text}` : text).slice(0, REPLY_MAX));
    inputRef.current?.focus();
  };

  /* ---------------------------- status and deletion ---------------------------- */

  const setStatus = async (status: "open" | "closed") => {
    setBusy(true);
    setNotice("");
    try {
      const { data } = await adminChat<AdminConversation>(`/conversations/${id}`, { method: "PATCH", body: { status } });
      setConversation(data);
      onChange(data);
      onActivity();
    } catch (err) {
      if (!guard(err)) setNotice(err instanceof Error ? err.message : "Couldn't update this conversation.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const name = conversation?.visitorName ?? "this customer";
    const ok = await confirmDialog({
      title: "Delete this conversation?",
      message: `The chat with ${name} and all of its messages will be permanently deleted. This can't be undone.`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    setBusy(true);
    setNotice("");
    try {
      await adminChat(`/conversations/${id}`, { method: "DELETE" });
      onDeleted(id);
    } catch (err) {
      if (err instanceof AdminChatError && err.status === 404) onDeleted(id);
      else if (!guard(err)) setNotice(err instanceof Error ? err.message : "Couldn't delete this conversation.");
    } finally {
      setBusy(false);
    }
  };

  const retry = (key: string) => {
    const message = messages.find((m) => m.key === key);
    if (message) void sendReply(message.body, key);
  };

  const closed = conversation?.status === "closed";
  const pageUrl = conversation?.pageUrl ?? null;

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={`Conversation with ${conversation?.visitorName ?? "customer"}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-sand px-3 py-3 sm:px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-black/60 hover:bg-sand focus-ring lg:hidden"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        {conversation && (
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-semibold text-brand"
            aria-hidden="true"
          >
            {initials(conversation.visitorName)}
          </span>
        )}
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="truncate font-display text-base font-semibold leading-tight">{conversation?.visitorName ?? "Conversation"}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-black/55">
            {conversation?.visitorPhone && (
              <a href={telHref(conversation.visitorPhone)} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                <Phone size={12} aria-hidden="true" /> {conversation.visitorPhone}
              </a>
            )}
            {pageUrl &&
              (/^\/(?!\/)/.test(pageUrl) ? (
                <a
                  href={pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 truncate hover:text-brand hover:underline"
                  title="The page this chat started on"
                >
                  <ExternalLink size={12} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">Started on {pageUrl}</span>
                </a>
              ) : (
                <span className="truncate">Started on {pageUrl}</span>
              ))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {closed && <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-medium text-black/60">Closed</span>}
          {conversation && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setStatus(closed ? "open" : "closed")}
              className="inline-flex items-center gap-1.5 rounded-full border border-sand px-3.5 py-1.5 text-xs font-medium hover:bg-sand focus-ring disabled:opacity-60"
            >
              {closed ? <LockOpen size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
              {closed ? "Reopen" : "Close chat"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            aria-label="Delete conversation"
            title="Delete conversation"
            className="flex size-8 items-center justify-center rounded-full text-red-600 hover:bg-red-50 focus-ring disabled:opacity-60"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      {load === "loading" && (
        <div className="flex flex-1 flex-col gap-3 p-4" aria-busy="true">
          <span className="sr-only">Loading conversation…</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`h-10 rounded-2xl skeleton ${i % 2 ? "ml-auto w-1/2" : "w-2/3"}`} />
          ))}
        </div>
      )}

      {load === "error" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-black/60">
          <p>Couldn&apos;t load this conversation.</p>
          <button
            type="button"
            onClick={() => {
              setLoad("loading");
              pollNow();
            }}
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark focus-ring"
          >
            Try again
          </button>
        </div>
      )}

      {load === "ready" && (
        <>
          <ChatMessageList
            messages={messages}
            self="admin"
            nowMs={nowMs}
            timeZone={ADMIN_TIME_ZONE}
            onRetry={retry}
            onDiscard={(key) => setMessages((prev) => prev.filter((m) => m.key !== key))}
            label="Messages"
            className="min-h-0 flex-1 bg-cream/40"
            empty={<p className="m-auto text-sm text-black/45">No messages yet.</p>}
          />
          <div className="flex flex-col gap-2 border-t border-sand bg-white px-3 pb-3 pt-2.5 sm:px-4">
            {notice && (
              <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700" role="alert">
                {notice}
              </p>
            )}
            {closed && (
              <p className="rounded-lg bg-sand/60 px-3 py-1.5 text-xs text-black/60">This chat is closed. Replying will reopen it.</p>
            )}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none" role="group" aria-label="Quick replies">
              {QUICK_REPLIES.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => insertQuickReply(text)}
                  title={text}
                  className="max-w-[16rem] shrink-0 truncate rounded-full border border-brand/25 bg-brand/5 px-3 py-1 text-xs font-medium text-brand hover:bg-brand/10 focus-ring"
                >
                  {text}
                </button>
              ))}
            </div>
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSend={submit}
              maxLength={REPLY_MAX}
              placeholder="Write a reply…  (Enter to send, Shift+Enter for a new line)"
              label="Reply"
              inputRef={inputRef}
              maxHeight={160}
              autoFocus={isDesktopNow()}
            />
          </div>
        </>
      )}
    </section>
  );
}
