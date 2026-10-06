import { NextResponse, type NextRequest } from "next/server";
import { NO_CONVERSATION, parseCursor, pollVisitor, visitorAppend } from "@/server/chat/service";
import { failure, readJsonBody, reply, setVisitorCookie, visitorToken } from "@/server/chat/visitor-http";

export const dynamic = "force-dynamic";

/**
 * Polling: messages newer than `after` (the id of the last message the widget has), the conversation status and the
 * unread count. `markRead=1` (panel open) zeroes the unread counter; `markRead=0` (badge refresh) leaves it.
 * `status: null` means the visitor has no conversation (staff deleted it): the widget goes back to the start form.
 */
export async function GET(request: NextRequest) {
  try {
    const visitor = visitorToken(request);
    if (!visitor) return reply({ messages: [], status: null, unread: 0 });
    const params = request.nextUrl.searchParams;
    return reply(await pollVisitor(visitor.hash, parseCursor(params.get("after")), params.get("markRead") === "1"));
  } catch (err) {
    return failure(err, "GET /api/chat/messages");
  }
}

/** Sends a message in the visitor's conversation (reopens it if staff closed it). */
export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    if (body instanceof NextResponse) return body;
    const visitor = visitorToken(request);
    const message = visitor ? await visitorAppend(visitor.hash, body.body) : null;
    if (!visitor || !message) return reply({ message: NO_CONVERSATION }, 404);
    // Sliding expiry: an active visitor keeps the same conversation.
    return setVisitorCookie(reply({ message, status: "open" }, 201), visitor.token);
  } catch (err) {
    return failure(err, "POST /api/chat/messages");
  }
}
