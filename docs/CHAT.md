# Live chat

Sutora has its own live chat. Customers click the chat bubble on the shop, type a message, and your team answers from the **Live Chat** page in the admin area. Everything runs on your own database (Neon) and your own website. There is no third-party chat account, no monthly chat fee and no outside company that sees your customers' messages.

If you would rather use [Tawk.to](https://www.tawk.to), that still works. See [Switching to Tawk.to](#switching-to-tawkto).

---

## 1. What you need to do

1. **Create the chat tables (once).** On the computer or server where you deploy, run:

   ```
   npm run db:migrate
   ```

   This applies every pending database update, including `0002_chat.sql`, which creates the two chat tables. It is safe to run again; it skips anything already applied. Until you do this, the admin Live Chat page shows a "not ready yet" notice and customers who try to chat see an error.

2. **Pick the chat system.** In your environment variables (Vercel project settings, or `.env.local` on your own machine):

   ```
   NEXT_PUBLIC_CHAT_PROVIDER=native
   ```

   `native` is the built-in chat. It is also what you get if you leave the variable out. Other values: `tawk` (see below) and `none` (no chat at all). After changing it, redeploy, because this setting is baked in when the site is built.

3. **Make sure `JWT_SECRET` is set.** You already need it for admin login. The chat also uses it to scramble visitors' IP addresses before storing them (see Privacy).

4. **Add a phone number (recommended).** In **Admin, Store Settings**, set the store phone. The chat then offers "Prefer to talk? Call ..." to customers and includes the number in its first automatic reply.

5. **Tell your staff** to sign in at `/admin/chat` (or use **Live Chat** in the left menu).

6. **During business hours, keep an admin tab open** (any admin page works, the Live Chat page is best) or turn on desktop alerts (see below). The system does not push messages to phones or email yet. It shows them in the admin area while someone is looking at it. Section 6 explains how to add email, SMS or WhatsApp alerts if you want them.

---

## 2. How it works (plain language)

### What the customer sees

- A round **chat button** sits in the bottom-right corner of every shop page, except checkout, where it is hidden so nothing distracts from placing the order. On phones it floats above the bottom menu bar (and above the "Add to cart" bar on product pages).
- Clicking it opens a small chat window (on phones: a full-screen sheet). The first time, the customer sees a friendly greeting, four quick-topic buttons ("Where is my order?", "Product question", "Delivery charges", "Bulk / wholesale"), and a short form: **name**, **phone (optional)** and **message**. A phone number, if given, must be a Bangladeshi mobile number such as 01712345678.
- After **Start chat**, the window turns into a normal conversation. Their messages appear on the right in indigo; your team's replies appear on the left. If a store phone number is set, the chat adds one automatic note: "Thanks! A Sutora team member will reply here shortly. You can also call us at ...".
- If the customer closes the window and your team replies later, a **yellow badge with a number** appears on the chat button, on any page, until they open it.
- If your team closes the conversation, the customer sees "This chat was closed. Send a message to reopen it." Their next message reopens it and puts it back at the top of your inbox.

### How the customer is recognised

There are no accounts. The first time someone starts a chat, their browser receives a small private cookie called `sutora_chat` (a random code; lasts 90 days; not readable by scripts on the page). The database stores only a scrambled fingerprint of that code. That cookie is how the same person gets the same conversation back when they come back or open another page. If they clear cookies, switch browser or use a private window, they start a new conversation. Their name and phone are remembered in the browser only to pre-fill the form next time.

### How messages travel ("polling")

The site does not keep a permanent connection open. Instead the chat window **asks the server for new messages** regularly:

| Who | When | How often |
| --- | --- | --- |
| Customer, chat window open | while the tab is visible | every 4 seconds |
| Customer, window closed, has chatted before | while the tab is visible | every 30 seconds (this drives the badge) |
| Customer who never chatted | never | nothing is requested until they open the chat |
| Staff, Live Chat page | list of conversations | every 8 seconds |
| Staff, an open conversation | new messages | every 4 seconds |
| Staff, any admin page | unread count for the menu badge | every 20 seconds |

All of these **pause while the browser tab is hidden** and catch up the moment the tab is visible again. If the server stops answering, the chat backs off (waits longer between tries) instead of hammering it. A message you send always appears instantly on your own screen; if it fails to send, it shows "Not sent. Retry" instead of vanishing.

The effect is a delay of up to about 4 seconds between a message being sent and appearing on the other side. That feels like a normal live chat for a shop.

### The admin inbox (Admin, Live Chat)

- **Left:** the list of conversations with tabs **Open / Closed / All**, a search box (name or phone), the customer's initials, their last message, how long ago, and a number badge when they have unread messages. Conversations with unread messages are always on top.
- **Right:** the conversation. The header has the customer's name, a tap-to-call phone link, the shop page where they started chatting, a **Close chat / Reopen** button and a **Delete** button (asks you to confirm). Below are the messages and a reply box: press **Enter** to send, **Shift+Enter** for a new line. Above the box are one-tap **quick replies** (for example the delivery charges) that drop ready-made text into the box for you to edit before sending.
- On phones the list and the conversation take turns, with a back arrow.
- Opening a conversation marks its messages as read.
- The **Live Chat** item in the left menu shows a yellow number badge with unread customer messages, on every admin page. On phones, a small yellow dot appears on the menu button.

### Desktop alerts (optional)

On the Live Chat page, press **Enable desktop alerts**. Your browser asks for permission once. After that, when new customer messages arrive **while the admin tab is in the background**, your computer shows a notification ("Sutora live chat: 2 unread customer messages"); clicking it brings you to the inbox. This is per browser: each staff member who wants alerts turns it on in their own browser. It only works while the admin tab (or the browser) is still open; with alerts on, the tab keeps checking every 20 seconds even when hidden. It cannot reach a closed browser, and some phone browsers do not support it.

---

## 3. Day-to-day use

- Reply quickly: customers expect a chat to answer within minutes. The window promises "Typically replies within a few minutes".
- When a question is finished, press **Close chat**. It leaves the Open tab so the inbox stays tidy. The customer can reopen it just by writing again.
- To find an old conversation, use the **Closed** or **All** tab and the search box. The list shows the newest 100 matches; search to narrow.
- To remove a conversation for good (for example a customer asks, or it is spam), press the bin icon and confirm. It deletes the whole conversation and every message; this cannot be undone.
- Messages are plain text. Links are not clickable and images or files cannot be sent. Customers can write up to 1,000 characters per message; staff up to 2,000.
- Several staff can use the inbox at once. Everyone sees the same conversations. Replies are recorded with the staff member's admin account, but the customer only sees "Sutora Support".

---

## 4. Limits, costs and database load

### Built-in protection against abuse

- A customer message is 1 to 1,000 characters; control characters are stripped; everything is stored and shown as plain text (never as HTML), so a message cannot run code.
- At most **20 messages per minute** per conversation. Beyond that the customer sees "You're sending messages too fast. Please wait a moment."
- At most **5 new conversations per hour** from the same internet connection (a scrambled form of the IP address is used for the count).
- All writes must come from your own website (the browser's `Origin` header is checked), so other sites cannot post into your chat from a visitor's browser.

### What the polling costs on Neon

Neon charges for how long the database is awake and for storage, not per query. Each poll is a single small, indexed lookup. Rough numbers:

- One visitor with the chat window open: about **15 requests per minute** (one every 4 seconds).
- **10** customers chatting at the same moment: about **150 requests per minute**, around 2.5 per second.
- **50** customers chatting at once would be about 12 per second. This is well within what the connection pool and a small Neon database handle, but it is also more than a small shop is likely to see.
- One staff member with the inbox and a conversation open: about **25 requests per minute**. A visible admin tab on another page: about 3 per minute.
- A visitor who chatted earlier and keeps browsing with the window closed: 2 per minute. A visitor who never chats: none.

The practical effect to know about: **while any chat window or admin tab is visible, the database stays awake.** On Neon's free plan the database normally "suspends" after a few minutes of no activity and wakes on the next request, which takes about a second. A staff member leaving a visible admin tab open for a 10 hour working day keeps it awake for those 10 hours. For a single small shop this is usually inside the free allowance, but plans and allowances change, so check the current numbers on neon.tech/pricing. If you want the database to be able to sleep, staff can switch to another tab (polling pauses; the menu badge then updates only when they come back, unless desktop alerts are on) or you can move to the push-based upgrade in section 6.

Storage is tiny: a message is roughly 1 KB, so 10,000 messages is on the order of 10 to 20 MB including indexes.

### Costs

There is no per-message fee and no extra service. The only cost is the Neon and hosting usage you already pay for, plus the small extra described above.

### Housekeeping

Nothing is deleted automatically. If you want to clear old closed conversations (for example older than a year), ask your developer to run this in the Neon SQL editor. Always back up or check the count first:

```sql
DELETE FROM chat_conversations
WHERE status = 'closed' AND last_message_at < now() - interval '365 days';
```

---

## 5. Privacy: what is stored

For each conversation the database keeps:

- the **name** and (optional) **phone** the customer typed;
- every **message** with its time and who wrote it (customer, staff or the automatic note), and which admin account sent each staff reply;
- the **page of your shop** where the chat began (for example `/products/merino-cloud`);
- the customer's **browser description** (user agent), shortened to 300 characters;
- a **scrambled (hashed) form of their IP address** (never the address itself) used only for the 5-chats-per-hour limit;
- a **scrambled form of their chat cookie**, so the cookie value cannot be reconstructed from the database;
- unread counters and timestamps.

Nothing is sent to any third party. The customer's browser holds the chat cookie and, optionally, their name and phone for pre-filling the form. Staff can delete a conversation at any time, which removes it and all its messages from the database (it can still exist in Neon's own backups for a short time, depending on your plan's history window). If your privacy policy lists what you collect, add "chat name, phone and messages, used to answer customer questions".

If you want to answer a customer's request to delete their data, find the conversation by name or phone in the inbox and delete it.

---

## 6. Optional upgrades and what they would need from you

None of these are built yet. Each is a small project, and each needs something from you first.

### Instant delivery instead of 4-second polling (push)

Services such as **Pusher** or **Ably** keep a live connection to each browser, so messages appear instantly and the database does not need to be polled by every open window (which also lets Neon sleep more). Needed from you: **create an account with Pusher Channels or Ably** (both have free tiers) and give your developer the **app id, key, secret and cluster** (Pusher) or an **API key** (Ably), to be stored as environment variables.

### Email, SMS or WhatsApp alerts for new chats

So staff learn about a new chat even with no admin tab open. Options:

- **Email:** a service such as **Resend**. Needed: a **Resend API key**, a **domain you own and have verified with Resend** (so mail comes from, say, `chat@yourshop.com`), and the **email address(es)** that should be notified.
- **WhatsApp:** the **WhatsApp Cloud API** (Meta). Needed: a **WhatsApp Business account**, a **business phone number** registered with the Cloud API, a **permanent access token**, the **phone number ID**, and the **staff number(s)** to notify. Meta has rules about message templates for business-initiated messages, which your developer will go through with you.
- **SMS:** a Bangladeshi SMS gateway or an international one. Needed: the **account and API credentials** and the **number(s)** to notify.

These alerts can be limited, for example to "the first message of a new conversation".

### Business hours and an automatic reply

Show "We're away, back at 10 am. Leave a message and we'll reply" outside opening hours. Needed from you: your **opening days and hours** (Asia/Dhaka time), **public holidays** if relevant, and the **wording** of the away message in English and, if you like, Bangla.

### Smaller improvements

- Editable quick replies in Store Settings (they are fixed in the code for now).
- Automatic clean-up of old conversations.
- Staff assignment ("this chat is mine") and internal notes.
- A "chat with us about this product" button on product pages that starts the chat with the product name filled in.

---

## 7. Switching to Tawk.to

1. Create an account at tawk.to, add a **property** (your website) and create a **widget**.
2. In the Tawk dashboard go to **Administration, then Chat Widget**. The embed code contains a link of the form `https://embed.tawk.to/<PROPERTY_ID>/<WIDGET_ID>`. Copy the two parts.
3. Set these environment variables:

   ```
   NEXT_PUBLIC_CHAT_PROVIDER=tawk
   NEXT_PUBLIC_TAWK_PROPERTY_ID=<PROPERTY_ID>
   NEXT_PUBLIC_TAWK_WIDGET_ID=<WIDGET_ID>
   ```

4. **Redeploy** (these values are fixed when the site is built).

The Tawk widget is hidden on checkout and positioned above the phone menu bar, as before. If either id is missing, nothing is loaded. The Live Chat page in the admin area stays available but unused (anything customers wrote earlier is still there). To switch back, set `NEXT_PUBLIC_CHAT_PROVIDER=native` and redeploy. To turn chat off completely, set it to `none`.

---

## 8. Troubleshooting

| Problem | What to check |
| --- | --- |
| Admin Live Chat page says "Live chat isn't ready yet" | Run `npm run db:migrate` against the production database, then reload. If you already did, check that the database connection works (other admin pages would fail too). |
| Customers see "Something went wrong" when starting a chat | Same as above: the chat tables are probably missing. |
| No chat button on the shop | Check `NEXT_PUBLIC_CHAT_PROVIDER` is not `none` or `tawk` with missing ids, and that you redeployed after changing it. The button is intentionally hidden on checkout. |
| A customer says their message "did not send" | The message stays on screen with "Retry". Usually a weak connection. If it says "too fast", they sent more than 20 messages in a minute. |
| "Too many chats were started from your connection" | More than 5 new chats from one internet connection within an hour. A shared office or mobile network can hit this; it clears after the hour. |
| Staff see no badge or alerts | The badge only updates while an admin tab is open and visible (or with desktop alerts on). Check the browser has not blocked notifications for the site. |
| Messages appear a few seconds late | Expected: the chat checks every 4 seconds. See section 6 for instant delivery. |

---

## 9. For developers

**Files**

- `db/migrations/0002_chat.sql`: `chat_conversations`, `chat_messages` and indexes.
- `src/server/chat/service.ts`: all SQL and validation, shared by both sides. `src/server/chat/visitor-http.ts`: cookie, Origin check and JSON helpers for the visitor routes.
- `src/app/api/chat/route.ts` and `src/app/api/chat/messages/route.ts`: the visitor API (cookie identity, not part of the admin dispatcher). Disallowed for crawlers in `robots.txt`.
- `src/server/modules/chat.ts`: admin endpoints, registered in the in-process router.
- `src/components/chat/*`: `ChatLauncher` (provider switch), `ChatWidget` (+ `ChatPrechat`, `ChatComposer`, `ChatMessageList`), `TawkChat`, `ChatInbox`, `AdminChatThread`, `ChatAlertsToggle`, `useChatUnread`, helpers (`use-poller`, `chat-utils`, `admin-api`, `chat-alerts`).
- `src/app/admin/(dashboard)/chat/`: the admin page and its loading skeleton. `AdminShell.tsx` holds the menu item and badge.

**Visitor API** (all JSON, `Cache-Control: no-store`, errors are `{ "message": "..." }`; POSTs need a same-origin `Origin` header or get 403):

| Request | Result |
| --- | --- |
| `GET /api/chat` | `{ conversation: { id, status, visitorName } or null, messages (latest 50), unread }`. Does not mark anything read. |
| `POST /api/chat` `{ name, phone?, message, pageUrl? }` | Creates the conversation (201, sets the `sutora_chat` cookie) or appends to the existing one (200). Returns the same shape as GET. |
| `GET /api/chat/messages?after=<id>&markRead=1or0` | `{ messages (newer than id, max 100), status, unread }`. `status: null` means the conversation no longer exists. `markRead=1` clears the visitor's unread count. |
| `POST /api/chat/messages` `{ body }` | `{ message, status: "open" }` (201); reopens a closed conversation. 404 if there is no conversation. |

**Admin API** (`auth: admin`; also reachable at `/api/v1/ecommerce-svc/admin-app/chat/...` with the admin cookie or a Bearer token; these writes do not flush the storefront cache):

| Request | Result |
| --- | --- |
| `GET /admin-app/chat/conversations?page&limit&status=open,closed,all&search` | Conversations, unread first then newest, with pagination. |
| `GET /admin-app/chat/unread-count` | `{ conversations, messages }`. |
| `GET /admin-app/chat/conversations/:id` | `{ conversation, messages (latest 100) }` and marks read. |
| `GET /admin-app/chat/conversations/:id/messages?after=<id>` | `{ messages, conversation }` newer than `after`; marks read. |
| `POST /admin-app/chat/conversations/:id/messages` `{ body }` | The new staff message (201); reopens the conversation. |
| `PATCH /admin-app/chat/conversations/:id` `{ status }` | `open` or `closed`. |
| `DELETE /admin-app/chat/conversations/:id` | Deletes the conversation and its messages. |

**Notes**

- Message ids are `bigserial` and travel as JSON numbers; they are the polling cursor. Clients must only advance the cursor from poll results, never from their own send response, or a reply written in between would be skipped. Both the widget and the inbox de-duplicate by id.
- "Mark read" counts unread messages newer than the id that was actually delivered, so a message arriving during a poll stays unread.
- Behind a proxy that does not set `x-forwarded-for` or `x-real-ip` the per-IP limit is skipped (not applied to all visitors at once). On Vercel the header is always set. If another host lets clients send their own `x-forwarded-for`, the limit can be evaded, so configure the proxy to overwrite it.
- Rate-limit constants live in `LIMITS` in `src/server/chat/service.ts`; the polling intervals are constants at the top of `ChatWidget.tsx`, `ChatInbox.tsx`, `AdminChatThread.tsx` and `useChatUnread.ts`.
