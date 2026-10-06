// First-party live chat: the SQL shared by the visitor route handlers (src/app/api/chat/**) and the admin
// endpoints (src/server/modules/chat.ts). No "server-only" import, like the rest of src/server.
//
// Conventions: message ids are bigserial in Postgres and travel as JSON numbers (fine at this scale); they are
// the polling cursor. Timestamps are ISO strings (`iso()` from migration 0001). Text is plain text only.
import { createHash, randomBytes } from "node:crypto";
import { db, tx, type Queryable } from "@/server/db";
import { ApiError, isUuid, type Pagination, pagination } from "@/server/http";
import { isValidBangladeshPhone } from "@/lib/validation";

export type ChatStatus = "open" | "closed";
export type ChatSender = "visitor" | "admin" | "system";

export type ChatMessageJson = { id: number; sender: ChatSender; body: string; createdAt: string };

/** What the storefront widget sees of a conversation. */
export type VisitorConversationJson = { id: string; status: ChatStatus; visitorName: string };

export type VisitorState = {
  conversation: VisitorConversationJson | null;
  messages: ChatMessageJson[];
  unread: number;
};

/** What the admin inbox sees of a conversation. */
export type ChatConversationJson = {
  id: string;
  visitorName: string;
  visitorPhone: string | null;
  status: ChatStatus;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastSender: ChatSender | null;
  unreadForAdmin: number;
  createdAt: string;
  pageUrl: string | null;
};

export const LIMITS = {
  name: 60,
  visitorMessage: 1000,
  adminMessage: 2000,
  pageUrl: 300,
  userAgent: 300,
  preview: 140,
  visitorMessagesPerMinute: 20,
  conversationsPerIpPerHour: 5,
  visitorInitialMessages: 50,
  adminInitialMessages: 100,
  pollMessages: 100,
} as const;

export const TOO_FAST = "You're sending messages too fast. Please wait a moment.";
export const TOO_MANY_CHATS = "Too many chats were started from your connection. Please try again later.";
export const NO_CONVERSATION = "Start a chat first.";

/* --------------------------------- text --------------------------------- */

// C0/C1 control characters except tab and newline, plus bidi override/isolate marks (they can be used to
// make a message read differently from what it says).
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩]/g;

/** Plain text: control characters removed, line breaks normalised, trimmed. `singleLine` also folds line breaks. */
export function cleanText(raw: unknown, opts: { singleLine?: boolean } = {}): string {
  if (typeof raw !== "string") return "";
  let text = raw.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "");
  text = opts.singleLine ? text.replace(/\s+/g, " ") : text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

/** A required message body (1..max characters after cleaning). */
export function messageBody(raw: unknown, max: number): string {
  if (raw !== undefined && raw !== null && typeof raw !== "string") throw new ApiError("Message must be text.", 400);
  const body = cleanText(raw);
  if (!body) throw new ApiError("Please type a message.", 400);
  if (body.length > max) throw new ApiError(`Messages can be at most ${max} characters.`, 400);
  return body;
}

export function visitorName(raw: unknown): string {
  if (raw !== undefined && raw !== null && typeof raw !== "string") throw new ApiError("Name must be text.", 400);
  const name = cleanText(raw, { singleLine: true });
  if (!name) throw new ApiError("Please enter your name.", 400);
  if (name.length > LIMITS.name) throw new ApiError(`Name must be ${LIMITS.name} characters or fewer.`, 400);
  return name;
}

/** Optional Bangladeshi mobile number; "+880 1712-345678" is accepted and stored as 01712345678. */
export function visitorPhone(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") throw new ApiError("Phone must be text.", 400);
  let digits = raw.replace(/[\s\-()+.]/g, "");
  if (/^8801\d{9}$/.test(digits)) digits = digits.slice(2);
  if (digits === "") return null;
  if (!isValidBangladeshPhone(digits)) throw new ApiError("Enter a valid 11-digit mobile number, e.g. 01712345678.", 400);
  return digits;
}

/** The page the chat started on: only same-site paths (`/products/...`) are kept, since staff see it as a link. */
export function pageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = cleanText(raw, { singleLine: true }).slice(0, LIMITS.pageUrl);
  return /^\/(?!\/)/.test(value) ? value : null;
}

function previewOf(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > LIMITS.preview ? `${flat.slice(0, LIMITS.preview - 1)}…` : flat;
}

/* ------------------------------ visitor identity ------------------------------ */

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function newVisitorToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isVisitorToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_RE.test(value);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Client IP from the proxy headers (first x-forwarded-for entry, else x-real-ip), or null when unknown. */
export function clientIp(headers: { get(name: string): string | null }): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim();
  return ip ? ip.slice(0, 100) : null;
}

/** sha256(ip + JWT_SECRET): enough to rate-limit, never stores the raw address. */
export function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  return createHash("sha256")
    .update(ip + (process.env.JWT_SECRET ?? ""))
    .digest("hex");
}

/* ------------------------------ SQL fragments ------------------------------ */

const MESSAGE_COLUMNS = `m.id::float8 AS id, m.sender, m.body, iso(m.created_at) AS "createdAt"`;

/** Conversation columns in the admin shape. */
const CONVERSATION_COLUMNS = `c.id, c.visitor_name AS "visitorName", c.visitor_phone AS "visitorPhone", c.status,
  iso(c.last_message_at) AS "lastMessageAt", c.last_message_preview AS "lastMessagePreview",
  c.last_sender AS "lastSender", c.unread_for_admin AS "unreadForAdmin", iso(c.created_at) AS "createdAt",
  c.page_url AS "pageUrl"`;

/** json array of the latest `limit` messages of `c`, oldest first. */
const latestMessagesJson = (limit: number) => `COALESCE((
  SELECT json_agg(t ORDER BY t.id) FROM (
    SELECT ${MESSAGE_COLUMNS} FROM chat_messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT ${limit}
  ) t), '[]'::json)`;

/** json array of messages of `c` newer than `$afterParam`, oldest first (at most `limit`). */
const messagesAfterJson = (afterParam: string, limit: number) => `COALESCE((
  SELECT json_agg(t ORDER BY t.id) FROM (
    SELECT ${MESSAGE_COLUMNS} FROM chat_messages m WHERE m.conversation_id = c.id AND m.id > ${afterParam}::bigint
    ORDER BY m.id ASC LIMIT ${limit}
  ) t), '[]'::json)`;

/** pg parses `json` columns; some drivers hand back the text. */
function asArray<T>(value: unknown): T[] {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? (value as T[]) : [];
}

/** A polling cursor: a non-negative safe integer, or null when absent/invalid. */
export function parseCursor(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined || !/^\d{1,15}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/* --------------------------------- visitor --------------------------------- */

type VisitorRow = { id: string; status: ChatStatus; visitorName: string; unread: number; messages: unknown };

/** The visitor's conversation with its latest messages (the first load of the widget). Does not mark anything read. */
export async function getVisitorState(tokenHash: string | null): Promise<VisitorState> {
  if (!tokenHash) return { conversation: null, messages: [], unread: 0 };
  const row = await db.one<VisitorRow>(
    `SELECT c.id, c.status, c.visitor_name AS "visitorName", c.unread_for_visitor AS unread,
            ${latestMessagesJson(LIMITS.visitorInitialMessages)} AS messages
       FROM chat_conversations c WHERE c.visitor_token_hash = $1`,
    [tokenHash]
  );
  if (!row) return { conversation: null, messages: [], unread: 0 };
  return {
    conversation: { id: row.id, status: row.status, visitorName: row.visitorName },
    messages: asArray<ChatMessageJson>(row.messages),
    unread: row.unread,
  };
}

export type VisitorPoll = { messages: ChatMessageJson[]; status: ChatStatus | null; unread: number };

/**
 * Messages newer than `after` (a missing cursor returns the latest page). `markRead` zeroes the visitor's unread
 * counter, counting only admin messages newer than what was just delivered so a reply that lands meanwhile still
 * shows up as unread. `status` is null when the visitor has no conversation (it was deleted).
 */
export async function pollVisitor(tokenHash: string, after: number | null, markRead: boolean): Promise<VisitorPoll> {
  const messagesSql =
    after === null ? latestMessagesJson(LIMITS.visitorInitialMessages) : messagesAfterJson("$2", LIMITS.pollMessages);
  const row = await db.one<VisitorRow>(
    `SELECT c.id, c.status, c.visitor_name AS "visitorName", c.unread_for_visitor AS unread, ${messagesSql} AS messages
       FROM chat_conversations c WHERE c.visitor_token_hash = $1`,
    after === null ? [tokenHash] : [tokenHash, after]
  );
  if (!row) return { messages: [], status: null, unread: 0 };
  const messages = asArray<ChatMessageJson>(row.messages);
  let unread = row.unread;
  if (markRead && unread > 0) {
    const seenUpTo = Math.max(after ?? 0, ...messages.map((m) => m.id));
    const updated = await db.one<{ unread: number }>(
      `UPDATE chat_conversations
          SET unread_for_visitor = (SELECT count(*)::int FROM chat_messages
                                     WHERE conversation_id = $1 AND sender = 'admin' AND id > $2::bigint)
        WHERE id = $1 RETURNING unread_for_visitor AS unread`,
      [row.id, seenUpTo]
    );
    unread = updated?.unread ?? 0;
  }
  return { messages, status: row.status, unread };
}

/** Appends a visitor message (reopens a closed conversation). Returns null when the visitor has no conversation. */
export async function visitorAppend(tokenHash: string, rawBody: unknown): Promise<ChatMessageJson | null> {
  const body = messageBody(rawBody, LIMITS.visitorMessage);
  const conversation = await db.one<{ id: string; recent: number }>(
    `SELECT c.id,
            (SELECT count(*)::int FROM chat_messages m
              WHERE m.conversation_id = c.id AND m.sender = 'visitor' AND m.created_at > now() - interval '1 minute') AS recent
       FROM chat_conversations c WHERE c.visitor_token_hash = $1`,
    [tokenHash]
  );
  if (!conversation) return null;
  if (conversation.recent >= LIMITS.visitorMessagesPerMinute) throw new ApiError(TOO_FAST, 429);
  const message = await db.one<ChatMessageJson>(
    `WITH msg AS (
       INSERT INTO chat_messages (conversation_id, sender, body) VALUES ($1, 'visitor', $2)
       RETURNING id, sender, body, created_at
     ), bump AS (
       UPDATE chat_conversations
          SET status = 'open', last_message_at = now(), last_message_preview = $3, last_sender = 'visitor',
              unread_for_admin = unread_for_admin + 1, updated_at = now()
        WHERE id = $1
     )
     SELECT id::float8 AS id, sender, body, iso(created_at) AS "createdAt" FROM msg`,
    [conversation.id, body, previewOf(body)]
  );
  return message;
}

export type StartInput = {
  /** The visitor's existing cookie token (hashed), if any. */
  tokenHash: string | null;
  name: unknown;
  phone: unknown;
  message: unknown;
  pageUrl: unknown;
  ipHash: string | null;
  userAgent: string | null;
};

/**
 * Starts a conversation (first message + an optional system greeting), or appends to the visitor's existing one.
 * `newToken` is the raw cookie value to set when a conversation was created.
 */
export async function startOrAppend(input: StartInput): Promise<{ state: VisitorState; newToken: string | null }> {
  const name = visitorName(input.name);
  const phone = visitorPhone(input.phone);
  const body = messageBody(input.message, LIMITS.visitorMessage);
  const page = pageUrl(input.pageUrl);

  if (input.tokenHash) {
    const existing = await visitorAppend(input.tokenHash, body);
    if (existing) {
      // Details given again (e.g. the form was shown after a reload) update the conversation.
      await db.query(
        `UPDATE chat_conversations SET visitor_name = $2, visitor_phone = COALESCE($3, visitor_phone), updated_at = now()
          WHERE visitor_token_hash = $1`,
        [input.tokenHash, name, phone]
      );
      return { state: await getVisitorState(input.tokenHash), newToken: null };
    }
  }

  if (input.ipHash) {
    const recent = await db.one<{ n: number }>(
      "SELECT count(*)::int AS n FROM chat_conversations WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
      [input.ipHash]
    );
    if ((recent?.n ?? 0) >= LIMITS.conversationsPerIpPerHour) throw new ApiError(TOO_MANY_CHATS, 429);
  }

  const storePhone = (await db.one<{ phone: string | null }>("SELECT phone FROM settings WHERE id = 1"))?.phone?.trim() || null;
  const token = newVisitorToken();
  const tokenHash = hashToken(token);
  await tx(async (q) => {
    const created = await q.query<{ id: string }>(
      `INSERT INTO chat_conversations
         (visitor_token_hash, visitor_name, visitor_phone, last_message_preview, last_sender, unread_for_admin,
          ip_hash, user_agent, page_url)
       VALUES ($1, $2, $3, $4, 'visitor', 1, $5, $6, $7) RETURNING id`,
      [tokenHash, name, phone, previewOf(body), input.ipHash, input.userAgent?.slice(0, LIMITS.userAgent) ?? null, page]
    );
    const id = created[0].id;
    await q.query("INSERT INTO chat_messages (conversation_id, sender, body) VALUES ($1, 'visitor', $2)", [id, body]);
    if (storePhone) {
      await q.query("INSERT INTO chat_messages (conversation_id, sender, body) VALUES ($1, 'system', $2)", [
        id,
        `Thanks! A Sutora team member will reply here shortly. You can also call us at ${storePhone}.`,
      ]);
    }
  });
  return { state: await getVisitorState(tokenHash), newToken: token };
}

/* ---------------------------------- admin ---------------------------------- */

export type ConversationFilter = { status: "open" | "closed" | "all"; search: string };

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

export async function listConversations(
  filter: ConversationFilter,
  paging: { page: number; limit: number; offset: number }
): Promise<{ items: ChatConversationJson[]; pagination: Pagination }> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.status !== "all") {
    params.push(filter.status);
    where.push(`c.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${escapeLike(filter.search)}%`);
    where.push(`(c.visitor_name ILIKE $${params.length} OR c.visitor_phone ILIKE $${params.length})`);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [count, items] = await Promise.all([
    db.one<{ n: number }>(`SELECT count(*)::int AS n FROM chat_conversations c ${clause}`, params),
    db.query<ChatConversationJson>(
      `SELECT ${CONVERSATION_COLUMNS} FROM chat_conversations c ${clause}
        ORDER BY (c.unread_for_admin > 0) DESC, c.last_message_at DESC, c.id
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, paging.limit, paging.offset]
    ),
  ]);
  return { items, pagination: pagination(count?.n ?? 0, paging.page, paging.limit) };
}

export async function unreadCount(): Promise<{ conversations: number; messages: number }> {
  const row = await db.one<{ conversations: number; messages: number }>(
    `SELECT count(*)::int AS conversations, COALESCE(sum(unread_for_admin), 0)::int AS messages
       FROM chat_conversations WHERE unread_for_admin > 0`
  );
  return row ?? { conversations: 0, messages: 0 };
}

type AdminRow = ChatConversationJson & { messages: unknown };

/** Marks the visitor messages up to `seenUpTo` as read; a visitor message that arrived meanwhile stays unread. */
async function markAdminRead(q: Queryable, conversationId: string, seenUpTo: number): Promise<number> {
  const row = (
    await q.query<{ unread: number }>(
      `UPDATE chat_conversations
          SET unread_for_admin = (SELECT count(*)::int FROM chat_messages
                                   WHERE conversation_id = $1 AND sender = 'visitor' AND id > $2::bigint)
        WHERE id = $1 RETURNING unread_for_admin AS unread`,
      [conversationId, seenUpTo]
    )
  )[0];
  return row?.unread ?? 0;
}

async function readForAdmin(id: string, messagesSql: string, params: unknown[]) {
  const row = await db.one<AdminRow>(
    `SELECT ${CONVERSATION_COLUMNS}, ${messagesSql} AS messages FROM chat_conversations c WHERE c.id = $1`,
    [id, ...params]
  );
  if (!row) throw new ApiError("Not found.", 404);
  const { messages: rawMessages, ...conversation } = row;
  const messages = asArray<ChatMessageJson>(rawMessages);
  if (conversation.unreadForAdmin > 0) {
    const seenUpTo = Math.max(0, ...messages.map((m) => m.id));
    conversation.unreadForAdmin = await markAdminRead(db, id, seenUpTo);
  }
  return { conversation: conversation as ChatConversationJson, messages };
}

/** A conversation with its latest messages; marks it read for the admin. */
export async function getConversation(id: string) {
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  return readForAdmin(id, latestMessagesJson(LIMITS.adminInitialMessages), []);
}

/** Messages newer than `after` (plus the conversation, whose status may have changed); marks them read. */
export async function conversationMessagesAfter(id: string, after: number) {
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  return readForAdmin(id, messagesAfterJson("$2", LIMITS.pollMessages), [after]);
}

export async function adminReply(id: string, adminId: string, rawBody: unknown): Promise<ChatMessageJson> {
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  const body = messageBody(rawBody, LIMITS.adminMessage);
  const message = await db.one<ChatMessageJson>(
    `WITH conv AS (
       UPDATE chat_conversations
          SET status = 'open', last_message_at = now(), last_message_preview = $3, last_sender = 'admin',
              unread_for_visitor = unread_for_visitor + 1, updated_at = now()
        WHERE id = $1 RETURNING id
     ), msg AS (
       INSERT INTO chat_messages (conversation_id, sender, body, admin_id)
       SELECT id, 'admin', $2, (SELECT id FROM admins WHERE id = $4) FROM conv
       RETURNING id, sender, body, created_at
     )
     SELECT id::float8 AS id, sender, body, iso(created_at) AS "createdAt" FROM msg`,
    [id, body, previewOf(body), adminId]
  );
  if (!message) throw new ApiError("Not found.", 404);
  return message;
}

export async function setConversationStatus(id: string, status: unknown): Promise<ChatConversationJson> {
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  if (status !== "open" && status !== "closed") throw new ApiError("Status must be open or closed.", 400);
  const row = await db.one<ChatConversationJson>(
    `WITH c AS (UPDATE chat_conversations SET status = $2, updated_at = now() WHERE id = $1 RETURNING *)
     SELECT ${CONVERSATION_COLUMNS} FROM c`,
    [id, status]
  );
  if (!row) throw new ApiError("Not found.", 404);
  return row;
}

export async function deleteConversation(id: string): Promise<void> {
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  const rows = await db.query("DELETE FROM chat_conversations WHERE id = $1 RETURNING id", [id]);
  if (rows.length === 0) throw new ApiError("Not found.", 404);
}
