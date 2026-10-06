-- 0002_chat: first-party live chat (storefront widget + admin inbox).
-- Applied by scripts/db-migrate.mjs inside a single transaction.

-- One conversation per anonymous visitor (identified by the httpOnly `sutora_chat` cookie; only the
-- sha256 of the cookie token is stored).
CREATE TABLE chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_token_hash text NOT NULL UNIQUE,
  visitor_name text NOT NULL,
  visitor_phone text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_message_preview text NOT NULL DEFAULT '',
  last_sender text,
  unread_for_admin integer NOT NULL DEFAULT 0,
  unread_for_visitor integer NOT NULL DEFAULT 0,
  ip_hash text,
  user_agent text,
  page_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_conversations_status_idx ON chat_conversations (status, last_message_at DESC);
CREATE INDEX chat_conversations_ip_idx ON chat_conversations (ip_hash, created_at);
-- Keeps the admin unread badge (polled every 20 s) a tiny index scan however many chats pile up.
CREATE INDEX chat_conversations_unread_idx ON chat_conversations (id) WHERE unread_for_admin > 0;

CREATE TABLE chat_messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('visitor', 'admin', 'system')),
  body text NOT NULL,
  admin_id uuid REFERENCES admins(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_messages_conversation_idx ON chat_messages (conversation_id, id);
