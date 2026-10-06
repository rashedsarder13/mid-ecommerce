"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessagesSquare, Search } from "lucide-react";
import { adminChat, useSessionGuard, type AdminConversation } from "@/components/chat/admin-api";
import { initials, relativeTime } from "@/components/chat/chat-utils";
import { AdminChatThread, ADMIN_TIME_ZONE } from "@/components/chat/AdminChatThread";
import { usePoller } from "@/components/chat/use-poller";

type Tab = "open" | "closed" | "all";

const TABS: { id: Tab; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
];
const LIST_POLL_MS = 8_000;
/** The API caps a page at 100; staff narrow older chats down with the search box. */
const LIST_LIMIT = 100;
const EMPTY_TEXT: Record<Tab, string> = {
  open: "No open conversations. New chats from the storefront appear here.",
  closed: "No closed conversations yet.",
  all: "No conversations yet. New chats from the storefront appear here.",
};

/** Staff inbox: conversation list on the left, the selected thread on the right (one pane at a time on phones). */
export function ChatInbox() {
  const guard = useSessionGuard();
  const [tab, setTab] = useState<Tab>("open");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [list, setList] = useState<AdminConversation[] | null>(null); // null until the first load
  const [total, setTotal] = useState(0);
  const [listError, setListError] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const requestSeq = useRef(0);

  // Search as you type, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const fetchList = useCallback(async (): Promise<boolean> => {
    const seq = ++requestSeq.current;
    try {
      const { data, pagination } = await adminChat<AdminConversation[]>("/conversations", {
        query: { status: tab, search, limit: LIST_LIMIT, page: 1 },
      });
      if (seq !== requestSeq.current) return true; // a newer request (another tab or search) took over
      setList(data);
      setTotal(pagination?.totalItems ?? data.length);
      setListError("");
      setNowMs(Date.now());
      return true;
    } catch (err) {
      if (guard(err)) return true;
      if (seq === requestSeq.current) setListError(err instanceof Error ? err.message : "Couldn't load conversations.");
      return false;
    }
  }, [tab, search, guard]);

  const refreshList = usePoller(fetchList, {
    intervalMs: LIST_POLL_MS,
    enabled: true,
    immediate: true,
    resetKey: `${tab}|${search}`,
  });

  /** Keeps a list row in step with what the open thread just learned (status, unread, preview). */
  const syncRow = useCallback((conversation: AdminConversation) => {
    setList((prev) => (prev ? prev.map((c) => (c.id === conversation.id ? conversation : c)) : prev));
  }, []);

  const handleDeleted = useCallback(
    (id: string) => {
      setActiveId((current) => (current === id ? null : current));
      setList((prev) => (prev ? prev.filter((c) => c.id !== id) : prev));
      refreshList();
    },
    [refreshList]
  );

  const active = list?.find((c) => c.id === activeId) ?? null;

  return (
    <div className="surface flex h-[calc(100dvh-11rem)] min-h-[28rem] overflow-hidden rounded-2xl lg:h-[calc(100dvh-10rem)]">
      {/* Conversation list */}
      <aside
        className={`min-h-0 w-full flex-col border-sand lg:flex lg:w-[340px] lg:shrink-0 lg:border-r ${activeId ? "hidden" : "flex"}`}
        aria-label="Conversations"
      >
        <div className="flex flex-col gap-3 border-b border-sand p-3">
          <div className="flex rounded-full bg-sand/60 p-1" role="tablist" aria-label="Conversation status">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  if (t.id === tab) return;
                  setTab(t.id);
                  setList(null);
                }}
                className={`flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-ring ${
                  tab === t.id ? "bg-white text-brand shadow-sm" : "text-black/55 hover:text-black/80"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="relative block">
            <span className="sr-only">Search conversations by name or phone</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/40" aria-hidden="true" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search name or phone"
              className="w-full rounded-xl border border-sand bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {list === null && !listError && <ListSkeleton />}
          {listError && (
            <p className="m-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
              {listError}
            </p>
          )}
          {list?.length === 0 && (
            <p className="p-6 text-center text-sm text-black/50">{search ? "No conversations match this search." : EMPTY_TEXT[tab]}</p>
          )}
          {list && list.length > 0 && (
            <ul>
              {list.map((c) => (
                <li key={c.id}>
                  <ConversationRow conversation={c} active={c.id === activeId} nowMs={nowMs} onSelect={() => setActiveId(c.id)} />
                </li>
              ))}
            </ul>
          )}
          {list && total > list.length && (
            <p className="p-3 text-center text-xs text-black/45">Showing the latest {list.length} of {total}. Use search to find older chats.</p>
          )}
        </div>
      </aside>

      {/* Selected thread */}
      <div className={`min-h-0 min-w-0 flex-1 flex-col lg:flex ${activeId ? "flex" : "hidden"}`}>
        {activeId ? (
          <AdminChatThread
            key={activeId}
            id={activeId}
            summary={active}
            onBack={() => setActiveId(null)}
            onChange={syncRow}
            onActivity={refreshList}
            onDeleted={handleDeleted}
          />
        ) : (
          <div className="m-auto flex max-w-xs flex-col items-center gap-2 p-8 text-center text-black/45">
            <MessagesSquare size={36} aria-hidden="true" />
            <p className="text-sm">Select a conversation to read and reply.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ConversationRow({
  conversation: c,
  active,
  nowMs,
  onSelect,
}: {
  conversation: AdminConversation;
  active: boolean;
  nowMs: number;
  onSelect: () => void;
}) {
  const unread = c.unreadForAdmin;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={`flex w-full items-start gap-3 border-b border-sand/60 px-3 py-3 text-left transition-colors hover:bg-cream focus-ring ${
        active ? "bg-brand/5 shadow-[inset_3px_0_0_var(--color-brand)]" : ""
      }`}
    >
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          c.status === "closed" ? "bg-sand text-black/50" : "bg-brand/10 text-brand"
        }`}
        aria-hidden="true"
      >
        {initials(c.visitorName)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-sm ${unread > 0 ? "font-semibold" : "font-medium"}`}>{c.visitorName}</span>
          <time dateTime={c.lastMessageAt} className="shrink-0 text-[11px] text-black/45">
            {relativeTime(c.lastMessageAt, nowMs, ADMIN_TIME_ZONE)}
          </time>
        </span>
        {c.visitorPhone && <span className="truncate text-xs text-black/50">{c.visitorPhone}</span>}
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-xs ${unread > 0 ? "font-medium text-black/75" : "text-black/55"}`}>
            {c.lastSender === "admin" && <span className="text-black/40">You: </span>}
            {c.lastMessagePreview}
          </span>
          {unread > 0 && (
            <span
              className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white"
              aria-label={`${unread} unread`}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Loading conversations…</span>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 border-b border-sand/60 px-3 py-3">
          <div className="size-10 shrink-0 rounded-full skeleton" />
          <div className="flex flex-1 flex-col gap-2 pt-0.5">
            <div className="h-3.5 w-2/5 rounded skeleton" />
            <div className="h-3 w-4/5 rounded skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}
