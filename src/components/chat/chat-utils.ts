// Client-side helpers shared by the storefront widget and the admin inbox.

export type ChatSender = "visitor" | "admin" | "system";
export type ChatStatus = "open" | "closed";

/** A message as the API returns it. */
export type ChatMessage = { id: number; sender: ChatSender; body: string; createdAt: string };

/** A message in a thread on screen: sent (has a server id), or still going out / failed (local only). */
export type ThreadMessage = {
  key: string;
  id: number | null;
  sender: ChatSender;
  body: string;
  createdAt: string;
  state: "sent" | "sending" | "failed";
  error?: string;
};

export function fromServer(message: ChatMessage): ThreadMessage {
  return { key: `m${message.id}`, id: message.id, sender: message.sender, body: message.body, createdAt: message.createdAt, state: "sent" };
}

/** Highest server message id in a thread (0 when there is none): the polling cursor. */
export function lastServerId(messages: ThreadMessage[]): number {
  let last = 0;
  for (const m of messages) if (m.id !== null && m.id > last) last = m.id;
  return last;
}

/**
 * Adds server messages to a thread without duplicates (a poll can deliver a message that a send already
 * returned), keeps sent messages ordered by id, and leaves unsent local messages at the end.
 */
export function mergeServerMessages(current: ThreadMessage[], incoming: ChatMessage[]): ThreadMessage[] {
  if (incoming.length === 0) return current;
  const known = new Set(current.filter((m) => m.id !== null).map((m) => m.id));
  const fresh = incoming.filter((m) => !known.has(m.id)).map(fromServer);
  if (fresh.length === 0) return current;
  const sent = [...current.filter((m) => m.id !== null), ...fresh].sort((a, b) => (a.id as number) - (b.id as number));
  return [...sent, ...current.filter((m) => m.id === null)];
}

/** Swaps an unsent local message for the server's copy (or just drops it when a poll already delivered that copy). */
export function resolvePending(current: ThreadMessage[], key: string, message: ChatMessage): ThreadMessage[] {
  const without = current.filter((m) => m.key !== key);
  if (without.some((m) => m.id === message.id)) return without;
  return mergeServerMessages(without, [message]);
}

/* ------------------------------ date and time ------------------------------ */

/** "5:40 PM" in the viewer's time zone, or in `timeZone` when given. */
export function clockTime(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(date);
}

function dayKey(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(date);
}

/** "Today", "Yesterday" or "Mon, 6 Oct". `nowMs` comes from state so rendering stays pure. */
export function dayLabel(iso: string, nowMs: number, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const key = dayKey(date, timeZone);
  if (key === dayKey(new Date(nowMs), timeZone)) return "Today";
  if (key === dayKey(new Date(nowMs - 24 * 60 * 60 * 1000), timeZone)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(date);
}

export function sameDay(a: string, b: string, timeZone?: string): boolean {
  return dayKey(new Date(a), timeZone) === dayKey(new Date(b), timeZone);
}

/** Compact age for the conversation list: "now", "5m", "3h", "Yesterday", "4d", "12 Sep". */
export function relativeTime(iso: string, nowMs: number, timeZone?: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor(Math.max(0, nowMs - then) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(new Date(then));
}

/** "Nusrat Jahan" -> "NJ", "karim" -> "K". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? [...parts[0]].slice(0, 1) : [[...parts[0]][0], [...parts[parts.length - 1]][0]];
  return letters.join("").toUpperCase();
}

/** `tel:` href for a phone number as people write it ("017 1234-5678"). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Message text from a failed API response body, or a fallback. */
export function errorMessage(json: unknown, fallback: string): string {
  const message = (json as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : fallback;
}
