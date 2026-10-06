"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { isValidBangladeshPhone } from "@/lib/validation";
import {
  errorMessage,
  fromServer,
  lastServerId,
  mergeServerMessages,
  resolvePending,
  type ChatMessage,
  type ChatStatus,
  type ThreadMessage,
} from "@/components/chat/chat-utils";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatMessageList } from "@/components/chat/ChatMessageList";
import {
  ChatPrechat,
  MESSAGE_MAX,
  NAME_MAX,
  type PrechatErrors,
  type PrechatForm,
} from "@/components/chat/ChatPrechat";
import { usePoller } from "@/components/chat/use-poller";

type Conversation = { id: string; status: ChatStatus; visitorName: string };
type ServerState = { conversation: Conversation | null; messages: ChatMessage[]; unread: number };
type PollReply = { messages: ChatMessage[]; status: ChatStatus | null; unread: number };

/** Panel open: poll quickly. Panel closed with a conversation: poll slowly to drive the unread badge. */
const POLL_OPEN_MS = 4_000;
const POLL_CLOSED_MS = 30_000;

const JSON_HEADERS = { "Content-Type": "application/json" };

/* ------------------------- remembered name / phone ------------------------- */
// Only the visitor's own name and phone (to prefill the form) and a hint that a chat exists, so a page load only
// asks the server about the conversation when there is one. The cookie is the identity; nothing sensitive is kept.
const HINT_KEY = "sutora:chat-visitor";
type Hint = { name: string; phone: string; active: boolean };

function readHint(): Hint {
  try {
    const raw = JSON.parse(localStorage.getItem(HINT_KEY) ?? "null") as Partial<Hint> | null;
    return {
      name: typeof raw?.name === "string" ? raw.name.slice(0, NAME_MAX) : "",
      phone: typeof raw?.phone === "string" ? raw.phone.slice(0, 11) : "",
      active: raw?.active === true,
    };
  } catch {
    return { name: "", phone: "", active: false };
  }
}

function writeHint(patch: Partial<Hint>) {
  try {
    localStorage.setItem(HINT_KEY, JSON.stringify({ ...readHint(), ...patch }));
  } catch {
    // private mode / blocked storage: the chat still works, just without prefill
  }
}

/* --------------------------------- layout --------------------------------- */

const DESKTOP_QUERY = "(min-width: 1024px)";
const subscribeDesktop = (onChange: () => void) => {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useIsDesktop = () =>
  useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false);

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* --------------------------------- widget --------------------------------- */

/** Storefront live chat: floating launcher + chat panel. Hidden on checkout. */
export function ChatWidget({ phone }: { phone?: string }) {
  const pathname = usePathname() ?? "";
  // Checkout stays focused (its pinned Place Order bar sits where the launcher would be).
  if (pathname === "/checkout" || pathname.startsWith("/checkout/")) return null;
  return <ChatWidgetInner phone={phone} pathname={pathname} />;
}

function ChatWidgetInner({ phone, pathname }: { phone?: string; pathname: string }) {
  const panelId = useId();
  const isDesktop = useIsDesktop();

  const [open, setOpen] = useState(false);
  // "idle": nothing loaded yet. "ready": we know whether the visitor has a conversation. "error": the first load failed.
  const [phase, setPhase] = useState<"idle" | "ready" | "error">("idle");
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [status, setStatus] = useState<ChatStatus>("open");
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const [draft, setDraft] = useState("");
  const [form, setForm] = useState<PrechatForm>(() => {
    const hint = readHint();
    return { name: hint.name, phone: hint.phone, message: "" };
  });
  const [errors, setErrors] = useState<PrechatErrors>({});
  const [starting, setStarting] = useState(false);

  const lastIdRef = useRef(0);
  const localSeq = useRef(0);
  const loadingRef = useRef(false);
  const wasOpen = useRef(false);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const resetConversation = useCallback(() => {
    setConversation(null);
    setMessages([]);
    setStatus("open");
    setUnread(0);
    lastIdRef.current = 0;
    writeHint({ active: false });
  }, []);

  const applyState = useCallback((state: ServerState) => {
    const thread = state.messages.map(fromServer);
    setConversation(state.conversation);
    setStatus(state.conversation?.status ?? "open");
    setMessages(thread);
    setUnread(state.unread);
    setNowMs(Date.now());
    lastIdRef.current = lastServerId(thread);
    setPhase("ready");
  }, []);

  /** The first look at the server: does this visitor already have a conversation? */
  const load = useCallback(() => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    fetch("/api/chat", { cache: "no-store", credentials: "same-origin" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<ServerState>;
      })
      .then(applyState)
      .catch(() => setPhase("error"))
      .finally(() => {
        loadingRef.current = false;
      });
  }, [applyState]);

  // A visitor who chatted before gets their unread badge without opening the panel.
  useEffect(() => {
    if (readHint().active) load();
  }, [load]);

  /** One poll. Returns false when the request failed (the poller then backs off). */
  const poll = useCallback(
    async (markRead: boolean): Promise<boolean> => {
      try {
        const res = await fetch(`/api/chat/messages?after=${lastIdRef.current}&markRead=${markRead ? 1 : 0}`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) return false;
        const reply = (await res.json()) as PollReply;
        if (reply.status === null) {
          resetConversation(); // staff deleted the conversation
          return true;
        }
        if (reply.messages.length > 0) {
          lastIdRef.current = Math.max(lastIdRef.current, ...reply.messages.map((m) => m.id));
          setMessages((prev) => mergeServerMessages(prev, reply.messages));
        }
        setStatus(reply.status);
        setUnread(reply.unread);
        setNowMs(Date.now());
        return true;
      } catch {
        return false;
      }
    },
    [resetConversation]
  );

  usePoller(() => poll(open), {
    intervalMs: open ? POLL_OPEN_MS : POLL_CLOSED_MS,
    enabled: phase === "ready" && conversation !== null,
    immediate: open,
  });

  /* ------------------------------ open / close ------------------------------ */

  const openPanel = () => {
    setOpen(true);
    setUnread(0);
    if (phase !== "ready") {
      setPhase("idle");
      load();
    }
  };
  const closePanel = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      launcherRef.current?.focus(); // back to where the visitor started
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  /* -------------------------------- sending -------------------------------- */

  const markFailed = useCallback((key: string, error: string) => {
    setMessages((prev) => prev.map((m) => (m.key === key ? { ...m, state: "failed", error } : m)));
  }, []);

  const sendMessage = useCallback(
    async (body: string, retryKey?: string) => {
      const key = retryKey ?? `local-${++localSeq.current}`;
      setMessages((prev) =>
        retryKey
          ? prev.map((m) => (m.key === key ? { ...m, state: "sending", error: undefined } : m))
          : [...prev, { key, id: null, sender: "visitor", body, createdAt: new Date().toISOString(), state: "sending" }]
      );
      setNowMs(Date.now());
      try {
        const res = await fetch("/api/chat/messages", {
          method: "POST",
          headers: JSON_HEADERS,
          credentials: "same-origin",
          body: JSON.stringify({ body }),
        });
        const json: unknown = await res.json().catch(() => null);
        if (res.status === 404) {
          // The conversation no longer exists: start over, keeping what the visitor wrote.
          resetConversation();
          setForm((f) => ({ ...f, message: body }));
          return;
        }
        if (!res.ok) return markFailed(key, errorMessage(json, "Couldn't send this message."));
        // The cursor (lastIdRef) is only moved by polls: a reply from staff written just before this
        // message must still arrive. The poll that delivers this message again is de-duplicated by id.
        setMessages((prev) => resolvePending(prev, key, (json as { message: ChatMessage }).message));
        setStatus("open");
      } catch {
        markFailed(key, "Couldn't send. Check your connection, then retry.");
      }
    },
    [markFailed, resetConversation]
  );

  const submitDraft = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    void sendMessage(body);
  };

  const startChat = async () => {
    const name = form.name.trim();
    const message = form.message.trim();
    const next: PrechatErrors = {};
    if (!name) next.name = "Please tell us your name.";
    if (form.phone && !isValidBangladeshPhone(form.phone)) next.phone = "Enter a valid 11-digit mobile number, e.g. 01712345678.";
    if (!message) next.message = "Please write a message, or pick a topic above.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStarting(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: JSON_HEADERS,
        credentials: "same-origin",
        body: JSON.stringify({ name, phone: form.phone, message, pageUrl: pathname }),
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setErrors({ form: errorMessage(json, "Couldn't start the chat. Please try again.") });
        return;
      }
      writeHint({ name, phone: form.phone, active: true });
      setForm((f) => ({ ...f, message: "" }));
      applyState(json as ServerState);
    } catch {
      setErrors({ form: "Couldn't connect. Check your internet connection and try again." });
    } finally {
      setStarting(false);
    }
  };

  const retry = (key: string) => {
    const message = messages.find((m) => m.key === key);
    if (message) void sendMessage(message.body, key);
  };
  const discard = (key: string) => setMessages((prev) => prev.filter((m) => m.key !== key));

  /* --------------------------------- render --------------------------------- */

  const showBadge = !open && unread > 0;
  // Mobile pages carry a bottom tab bar (4.25rem); the product page swaps it for a taller purchase bar.
  const isProductPage = /^\/products\/[^/]+$/.test(pathname);
  const position = isProductPage
    ? "bottom-[calc(6rem+env(safe-area-inset-bottom,0px))]"
    : "bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]";

  return (
    <>
      <div className={`group fixed right-4 z-30 ${position} lg:bottom-6 lg:right-6`}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 lg:block"
          style={{ visibility: open ? "hidden" : undefined }}
        >
          Chat with us
        </span>
        <button
          ref={launcherRef}
          type="button"
          onClick={() => (open ? closePanel() : openPanel())}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-haspopup="dialog"
          aria-label={open ? "Close chat" : unread > 0 ? `Open chat, ${unread} new ${unread === 1 ? "message" : "messages"}` : "Open chat"}
          className="relative flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition-colors hover:bg-brand-dark motion-safe:transition-transform motion-safe:hover:scale-105 focus-ring"
        >
          {open ? <X size={24} aria-hidden="true" /> : <MessageCircle size={26} aria-hidden="true" />}
          {showBadge && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold leading-none text-ink ring-2 ring-white"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </div>

      {open && (
        <ChatPanel
          id={panelId}
          isDesktop={isDesktop}
          phase={phase}
          conversation={conversation}
          status={status}
          messages={messages}
          nowMs={nowMs}
          draft={draft}
          setDraft={setDraft}
          onSend={submitDraft}
          onRetry={retry}
          onDiscard={discard}
          onClose={closePanel}
          onReload={() => {
            setPhase("idle");
            load();
          }}
          form={form}
          errors={errors}
          starting={starting}
          phone={phone}
          onFormChange={setForm}
          onFieldError={(field, message) => setErrors((prev) => ({ ...prev, [field]: message, form: undefined }))}
          onStart={startChat}
        />
      )}
    </>
  );
}

/* ---------------------------------- panel ---------------------------------- */

type PanelProps = {
  id: string;
  isDesktop: boolean;
  phase: "idle" | "ready" | "error";
  conversation: Conversation | null;
  status: ChatStatus;
  messages: ThreadMessage[];
  nowMs: number;
  draft: string;
  setDraft: (value: string) => void;
  onSend: () => void;
  onRetry: (key: string) => void;
  onDiscard: (key: string) => void;
  onClose: () => void;
  onReload: () => void;
  form: PrechatForm;
  errors: PrechatErrors;
  starting: boolean;
  phone?: string;
  onFormChange: (form: PrechatForm) => void;
  onFieldError: (field: keyof PrechatErrors, message?: string) => void;
  onStart: () => void;
};

function ChatPanel(props: PanelProps) {
  const { id, isDesktop, phase, conversation, status, messages, nowMs, draft, setDraft, onSend, onRetry, onDiscard, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Move focus into the panel (desktop focuses the first field itself; phones get the panel so no keyboard pops up).
  useEffect(() => {
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, []);

  // Phones: the sheet covers the page, so the page behind must not scroll, and the sheet follows the visible area
  // when the on-screen keyboard opens.
  useEffect(() => {
    if (isDesktop) return;
    const el = ref.current;
    const viewport = window.visualViewport;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const fit = () => {
      if (!el || !viewport) return;
      el.style.height = `${viewport.height}px`;
      el.style.top = `${viewport.offsetTop}px`;
    };
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      document.body.style.overflow = previousOverflow;
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      if (el) {
        el.style.height = "";
        el.style.top = "";
      }
    };
  }, [isDesktop]);

  // Modal on phones: Tab stays inside the sheet.
  const trapFocus = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || isDesktop || !ref.current) return;
    const nodes = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-modal={isDesktop ? undefined : true}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={trapFocus}
      className="surface fixed inset-0 z-[65] flex flex-col overflow-hidden bg-white outline-none max-lg:!rounded-none max-lg:!border-0 max-lg:!shadow-none animate-fade-in lg:inset-auto lg:bottom-24 lg:right-6 lg:z-40 lg:h-[560px] lg:max-h-[calc(100vh-8rem)] lg:w-[380px] lg:rounded-2xl lg:!shadow-2xl"
    >
      <header className="flex items-center gap-3 bg-brand px-4 py-3 text-white pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10" aria-hidden="true">
          <Logo mark inverted className="h-9" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="font-display text-base font-semibold leading-tight">
            Sutora Support
          </h2>
          <p className="text-xs text-white/75">Typically replies within a few minutes</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-ring"
        >
          <X size={22} aria-hidden="true" />
        </button>
      </header>

      {phase === "idle" && (
        <div className="flex flex-1 items-center justify-center p-6 text-sm text-black/50" role="status">
          Loading…
        </div>
      )}

      {phase === "error" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-black/60">
          <p>Couldn&apos;t reach the chat right now.</p>
          <button
            type="button"
            onClick={props.onReload}
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark focus-ring"
          >
            Try again
          </button>
          {props.phone && (
            <p className="text-xs">
              Or call us on{" "}
              <a href={`tel:${props.phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-brand underline underline-offset-2">
                {props.phone}
              </a>
            </p>
          )}
        </div>
      )}

      {phase === "ready" && !conversation && (
        <ChatPrechat
          form={props.form}
          errors={props.errors}
          busy={props.starting}
          phone={props.phone}
          autoFocus={isDesktop}
          onChange={props.onFormChange}
          setError={props.onFieldError}
          onSubmit={props.onStart}
        />
      )}

      {phase === "ready" && conversation && (
        <>
          <ChatMessageList
            messages={messages}
            self="visitor"
            nowMs={nowMs}
            onRetry={onRetry}
            onDiscard={onDiscard}
            label="Chat messages"
            className="min-h-0 flex-1 bg-cream/40"
          />
          <div className="flex flex-col gap-2 border-t border-sand bg-white px-3 pb-3 pt-2.5 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
            {status === "closed" && (
              <p className="rounded-lg bg-sand/60 px-3 py-1.5 text-center text-xs text-black/60">
                This chat was closed — send a message to reopen it.
              </p>
            )}
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSend={onSend}
              maxLength={MESSAGE_MAX}
              placeholder="Type your message…"
              label="Your message"
              autoFocus={isDesktop}
            />
          </div>
        </>
      )}
    </div>
  );
}
