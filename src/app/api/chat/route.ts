import { NextResponse, type NextRequest } from "next/server";
import { clientIp, getVisitorState, hashIp, startOrAppend } from "@/server/chat/service";
import { failure, readJsonBody, reply, setVisitorCookie, visitorToken } from "@/server/chat/visitor-http";

// Visitor side of the live chat. Identity is the httpOnly `sutora_chat` cookie, so these are plain route handlers
// (not the admin API dispatcher). Responses are never cached.
export const dynamic = "force-dynamic";

/** The visitor's conversation and its latest messages (does not mark anything read). */
export async function GET(request: NextRequest) {
  try {
    return reply(await getVisitorState(visitorToken(request)?.hash ?? null));
  } catch (err) {
    return failure(err, "GET /api/chat");
  }
}

/** Starts a conversation (name, optional phone, first message), or appends to the visitor's existing one. */
export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    if (body instanceof NextResponse) return body;
    const existing = visitorToken(request);
    const { state, newToken } = await startOrAppend({
      tokenHash: existing?.hash ?? null,
      name: body.name,
      phone: body.phone,
      message: body.message,
      pageUrl: body.pageUrl,
      ipHash: hashIp(clientIp(request.headers)),
      userAgent: request.headers.get("user-agent"),
    });
    const response = reply(state, newToken ? 201 : 200);
    const token = newToken ?? existing?.token;
    return token ? setVisitorCookie(response, token) : response;
  } catch (err) {
    return failure(err, "POST /api/chat");
  }
}
