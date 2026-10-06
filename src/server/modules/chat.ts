// Live-chat admin endpoints (the inbox). Visitors do not use these: the storefront widget talks to the cookie-based
// route handlers in src/app/api/chat/**. Both sides share src/server/chat/service.ts.
import { ApiError, bodyObject, parsePaging, type Route } from "@/server/http";
import {
  adminReply,
  conversationMessagesAfter,
  deleteConversation,
  getConversation,
  listConversations,
  parseCursor,
  setConversationStatus,
  unreadCount,
} from "@/server/chat/service";

const STATUSES = ["open", "closed", "all"] as const;
type StatusFilter = (typeof STATUSES)[number];

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/admin-app/chat/conversations",
    auth: "admin",
    async handler(ctx) {
      const status = (ctx.query.status ?? "all") as StatusFilter;
      if (!STATUSES.includes(status)) throw new ApiError("Status must be open, closed or all.", 400);
      const search = (ctx.query.search ?? "").trim().slice(0, 100);
      const { items, pagination } = await listConversations({ status, search }, parsePaging(ctx.query));
      return { data: items, pagination };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/chat/unread-count",
    auth: "admin",
    async handler() {
      return { data: await unreadCount() };
    },
  },
  {
    // The conversation with its latest 100 messages; opening it marks it read.
    method: "GET",
    pattern: "/admin-app/chat/conversations/:id",
    auth: "admin",
    async handler(ctx) {
      return { data: await getConversation(ctx.params.id) };
    },
  },
  {
    // Polling: messages newer than `after` (the id of the last message the client has).
    method: "GET",
    pattern: "/admin-app/chat/conversations/:id/messages",
    auth: "admin",
    async handler(ctx) {
      const after = parseCursor(ctx.query.after ?? "0");
      if (after === null) throw new ApiError("after must be a message id.", 400);
      return { data: await conversationMessagesAfter(ctx.params.id, after) };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/chat/conversations/:id/messages",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      return { status: 201, data: await adminReply(ctx.params.id, ctx.admin!.id, body.body) };
    },
  },
  {
    method: "PATCH",
    pattern: "/admin-app/chat/conversations/:id",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      return { data: await setConversationStatus(ctx.params.id, body.status), message: "Conversation updated." };
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/chat/conversations/:id",
    auth: "admin",
    async handler(ctx) {
      await deleteConversation(ctx.params.id);
      return { message: "Conversation deleted." };
    },
  },
];
