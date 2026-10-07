import { ChatWidget } from "@/components/chat/ChatWidget";

/**
 * The storefront's live chat, picked by NEXT_PUBLIC_CHAT_PROVIDER:
 *   native (default)  the built-in chat (widget + /admin/chat inbox)
 *   none              no chat
 * Server-safe: it only chooses; the widget is a client component.
 */
export function ChatLauncher({ phone }: { phone?: string }) {
  const provider = (process.env.NEXT_PUBLIC_CHAT_PROVIDER ?? "native").trim().toLowerCase();
  if (provider === "none") return null;
  return <ChatWidget phone={phone?.trim() || undefined} />;
}
