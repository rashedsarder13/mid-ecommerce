// Courier webhooks (POST /api/webhooks/couriers/:courier). Each courier authenticates differently:
//   Steadfast  Authorization: Bearer <STEADFAST_WEBHOOK_TOKEN>
//   Pathao     X-PATHAO-Signature: <PATHAO_WEBHOOK_SECRET>; we must answer 202 and echo the integration header
//   RedX       ?token=<REDX_WEBHOOK_TOKEN> in the callback URL you register with RedX (or an X-Webhook-Token header)
// A webhook whose secret is not configured is refused, never accepted unauthenticated.
import { createHash, timingSafeEqual } from "node:crypto";
import { env, num, obj, text } from "@/server/couriers/http";
import { normalizeStatus } from "@/server/couriers/status";
import { findShipment, recordUpdate } from "@/server/shipping/service";

export type WebhookResult = { status: number; body: unknown; headers?: Record<string, string>; changed?: boolean };

/** Value Pathao expects back in `X-Pathao-Merchant-Webhook-Integration-Secret` (from Pathao's merchant docs). */
const PATHAO_INTEGRATION_DEFAULT = "f3992ecc-59da-4cbe-a049-a13da2018d51";

function sameSecret(given: string | null | undefined, expected: string): boolean {
  if (!given || !expected) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

const refused = (message: string, status = 401): WebhookResult => ({ status, body: { status: "error", message } });

async function apply(
  courier: "steadfast" | "pathao" | "redx",
  ids: { consignmentId?: string | null; trackingCode?: string | null; merchantRef?: string | null },
  update: { courierStatus: string | null; message: string | null; deliveryFee?: number | null; payload: unknown }
): Promise<{ found: boolean; changed: boolean }> {
  const id = await findShipment(courier, ids);
  if (!id) return { found: false, changed: false };
  const before = update.courierStatus;
  const result = await recordUpdate(id, {
    courierStatus: before,
    status: before ? normalizeStatus(courier, before) : "unknown",
    message: update.message,
    deliveryFee: update.deliveryFee ?? null,
    source: "webhook",
    payload: update.payload,
  });
  return { found: true, changed: !!result };
}

export async function handleCourierWebhook(
  courier: string,
  req: { headers: Headers; query: URLSearchParams; body: unknown }
): Promise<WebhookResult> {
  const body = obj(req.body);

  if (courier === "steadfast") {
    const secret = env("STEADFAST_WEBHOOK_TOKEN");
    if (!secret) return refused("Webhook is not configured.", 503);
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
    if (!sameSecret(token, secret)) return refused("Unauthorized.");
    const status = body.notification_type === "tracking_update" ? null : text(body.status);
    const { found, changed } = await apply(
      "steadfast",
      { consignmentId: text(body.consignment_id), merchantRef: text(body.invoice) },
      { courierStatus: status, message: text(body.tracking_message), deliveryFee: num(body.delivery_charge), payload: body }
    );
    return { status: 200, body: { status: "success", message: found ? "Webhook received successfully." : "Ignored: unknown consignment." }, changed };
  }

  if (courier === "pathao") {
    const secret = env("PATHAO_WEBHOOK_SECRET");
    if (!secret) return refused("Webhook is not configured.", 503);
    if (!sameSecret(req.headers.get("x-pathao-signature"), secret)) return refused("Unauthorized.");
    const headers = { "X-Pathao-Merchant-Webhook-Integration-Secret": env("PATHAO_WEBHOOK_INTEGRATION_SECRET") || PATHAO_INTEGRATION_DEFAULT };
    const event = text(body.event);
    if (!event || event === "webhook_integration" || !event.startsWith("order.")) {
      return { status: 202, headers, body: { status: "success", message: "Acknowledged." } };
    }
    // "order.updated" carries no status of its own.
    const courierStatus = event === "order.updated" ? null : event;
    const reason = text(body.reason);
    const { changed } = await apply(
      "pathao",
      { consignmentId: text(body.consignment_id), merchantRef: text(body.merchant_order_id) },
      { courierStatus, message: reason ? `${event}: ${reason}` : event, deliveryFee: num(body.delivery_fee), payload: body }
    );
    return { status: 202, headers, body: { status: "success", message: "Webhook received successfully." }, changed };
  }

  if (courier === "redx") {
    const secret = env("REDX_WEBHOOK_TOKEN");
    if (!secret) return refused("Webhook is not configured.", 503);
    if (!sameSecret(req.query.get("token") ?? req.headers.get("x-webhook-token"), secret)) return refused("Unauthorized.");
    const { found, changed } = await apply(
      "redx",
      { trackingCode: text(body.tracking_number), merchantRef: text(body.invoice_number) },
      { courierStatus: text(body.status), message: text(body.message_en), payload: body }
    );
    return { status: 200, body: { status: "success", message: found ? "Webhook received successfully." : "Ignored: unknown parcel." }, changed };
  }

  return refused("Unknown courier.", 404);
}
