import { ChatWidget } from "@/components/chat/ChatWidget";
import { TawkChat } from "@/components/chat/TawkChat";

/**
 * The storefront's live chat, picked by NEXT_PUBLIC_CHAT_PROVIDER:
 *   native (default)  the built-in chat (widget + /admin/chat inbox)
 *   tawk              Tawk.to, using NEXT_PUBLIC_TAWK_PROPERTY_ID / NEXT_PUBLIC_TAWK_WIDGET_ID
 *   none              no chat
 * Server-safe: it only chooses; the chosen widget is a client component.
 */
export function ChatLauncher({ phone }: { phone?: string }) {
  const provider = (process.env.NEXT_PUBLIC_CHAT_PROVIDER ?? "native").trim().toLowerCase();
  if (provider === "none") return null;
  if (provider === "tawk") return <TawkChat />;
  return <ChatWidget phone={phone?.trim() || undefined} />;
}
