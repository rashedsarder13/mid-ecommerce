// OpenAPI paths and schemas of the VISITOR side of the live chat (src/app/api/chat/**). These are plain route
// handlers, not entries in the API route table, so they are described by hand here. Unlike the rest of the API
// they use NO envelope: the JSON body is the payload itself, and errors are `{ message }`.
// The admin chat inbox (/admin-app/chat/**) is intentionally not documented.
import { t, type Schema } from "@/server/openapi/schemas";

export const CHAT_TAG = {
  name: "Chat",
  description:
    "Customer-facing live chat with the shop. No envelope: the body is the payload itself. The customer is identified by the httpOnly cookie `sutora_chat` (set when the first message is sent, valid 90 days), so keep a cookie jar. Write requests must carry an `Origin` header whose host is the shop's own host. Poll `GET /api/chat/messages` for replies.",
};

export const chatSchemas: Record<string, Schema> = {
  ChatMessage: t.obj({
    id: t.int({ description: "Also the polling cursor (`after`)" }),
    sender: t.enum(["visitor", "admin", "system"]),
    body: t.str(),
    createdAt: t.dt(),
  }),
  ChatConversation: t.obj({ id: t.uuid(), status: t.enum(["open", "closed"]), visitorName: t.str() }),
  ChatState: t.obj({
    conversation: t.nullable(t.ref("ChatConversation")),
    messages: t.arr(t.ref("ChatMessage"), { description: "Latest 50" }),
    unread: t.int({ description: "Replies the customer has not seen yet" }),
  }),
  ChatStartInput: t.obj(
    {
      name: t.str({ maxLength: 60 }),
      phone: t.str({ pattern: "^01[3-9]\\d{8}$", examples: ["01712345678"], description: "Optional Bangladeshi mobile number" }),
      message: t.str({ maxLength: 1000 }),
      pageUrl: t.str({ description: "Optional site path the customer was on, starting with `/`" }),
    },
    ["name", "message"]
  ),
  ChatPoll: t.obj({
    messages: t.arr(t.ref("ChatMessage"), { description: "Messages newer than `after` (at most 100)" }),
    status: t.nullable(t.enum(["open", "closed"])),
    unread: t.int(),
  }),
};

const json = (schema: Schema) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(t.ref("Error")) });

const COMMON_ERRORS = {
  "403": err("Cross-site request blocked (missing or foreign `Origin` header)"),
  "413": err("Message too large"),
  "429": err("Rate limit: 20 messages a minute per conversation, 5 new conversations an hour per connection"),
  "500": err("Server error"),
};

export const chatPaths: Record<string, Record<string, unknown>> = {
  "/api/chat": {
    get: {
      tags: ["Chat"],
      summary: "Get the customer's conversation",
      description: "Returns `conversation: null` when this cookie has no conversation yet. Marks nothing as read.",
      operationId: "getChat",
      responses: { "200": { description: "Success", content: json(t.ref("ChatState")) }, "500": err("Server error") },
    },
    post: {
      tags: ["Chat"],
      summary: "Start a conversation, or add a message to the existing one",
      description: "Creates the conversation and sets the `sutora_chat` cookie on first use (201); later calls with the cookie append the message (200).",
      operationId: "postChat",
      requestBody: { required: true, content: json(t.ref("ChatStartInput")) },
      responses: {
        "201": { description: "Conversation created; the `sutora_chat` cookie is set", content: json(t.ref("ChatState")) },
        "200": { description: "Message added to the existing conversation", content: json(t.ref("ChatState")) },
        "400": err("Invalid input"),
        ...COMMON_ERRORS,
      },
    },
  },
  "/api/chat/messages": {
    get: {
      tags: ["Chat"],
      summary: "Poll for new messages",
      description: "`status: null` means the conversation no longer exists (the shop deleted it): show the start form again.",
      operationId: "getChatMessages",
      parameters: [
        { name: "after", in: "query", required: false, schema: t.int({ minimum: 0 }), description: "Id of the newest message you already have; omit for the latest page" },
        { name: "markRead", in: "query", required: false, schema: t.enum(["0", "1"]), description: "`1` zeroes the unread counter (chat screen open); `0` leaves it (badge refresh)" },
      ],
      responses: { "200": { description: "Success", content: json(t.ref("ChatPoll")) }, "500": err("Server error") },
    },
    post: {
      tags: ["Chat"],
      summary: "Send a message in the existing conversation",
      description: "Reopens the conversation if the shop closed it.",
      operationId: "postChatMessages",
      requestBody: { required: true, content: json(t.obj({ body: t.str({ maxLength: 1000 }) })) },
      responses: {
        "201": { description: "Sent", content: json(t.obj({ message: t.ref("ChatMessage"), status: t.enum(["open"]) })) },
        "400": err("Invalid input"),
        "404": err("`Start a chat first.` (no conversation for this cookie)"),
        ...COMMON_ERRORS,
      },
    },
  },
};
