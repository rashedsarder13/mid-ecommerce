import "server-only";
import { headers } from "next/headers";
import { clientIp } from "@/server/chat/service";

/** The caller's IP from the request headers, for in-process API calls (the REST adapter reads its own request). */
export async function requestIp(): Promise<string | undefined> {
  return clientIp(await headers()) ?? undefined;
}
