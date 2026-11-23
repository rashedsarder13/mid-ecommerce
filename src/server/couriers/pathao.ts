// Pathao Courier merchant API ("Aladdin"): production https://api-hermes.pathao.com, sandbox
// https://courier-api-sandbox.pathao.com. OAuth password grant -> access token (cached in `courier_tokens`,
// refreshed with the refresh token). Booking: POST /aladdin/api/v1/orders. Status: GET /orders/:id/info.
// Locations: city-list, zone-list, area-list. Pathao pushes status changes to a webhook.
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { courierFetch, env, missingEnv, num, obj, text } from "@/server/couriers/http";
import type { BookingInput, BookingResult, CourierInfo, CourierProvider, ShipmentRef, StatusResult } from "@/server/couriers/types";

const LABEL = "Pathao";
/** Enough to sign in (list stores, cities, ...); booking also needs PATHAO_STORE_ID. */
const AUTH_ENV = ["PATHAO_CLIENT_ID", "PATHAO_CLIENT_SECRET", "PATHAO_USERNAME", "PATHAO_PASSWORD"];
const REQUIRED = [...AUTH_ENV, "PATHAO_STORE_ID"];
const DEFAULT_BASE = "https://api-hermes.pathao.com";
/** Renew a token this long before Pathao says it expires. */
const EXPIRY_MARGIN_SECONDS = 300;

const base = () => (env("PATHAO_BASE_URL") || DEFAULT_BASE).replace(/\/+$/, "");
const api = (path: string) => `${base()}/aladdin/api/v1/${path}`;

function assertCanSignIn() {
  const missing = missingEnv(AUTH_ENV);
  if (missing.length) throw new ApiError(`${LABEL} is not set up. Add ${missing.join(", ")} to the environment.`, 400);
}

type TokenRow = { access_token: string; refresh_token: string | null; valid: boolean };

async function issueToken(grant: Record<string, string>): Promise<string> {
  const json = obj(
    await courierFetch(LABEL, api("issue-token"), {
      method: "POST",
      body: { client_id: env("PATHAO_CLIENT_ID"), client_secret: env("PATHAO_CLIENT_SECRET"), ...grant },
    })
  );
  const access = text(json.access_token);
  if (!access) throw new ApiError(`${LABEL}: sign-in failed. Check PATHAO_USERNAME and PATHAO_PASSWORD.`, 502);
  const expiresIn = Math.max(60, num(json.expires_in) ?? 3600);
  await db.query(
    `INSERT INTO courier_tokens (courier, access_token, refresh_token, expires_at, updated_at)
     VALUES ('pathao', $1, $2, now() + make_interval(secs => $3), now())
     ON CONFLICT (courier) DO UPDATE SET access_token = EXCLUDED.access_token, refresh_token = EXCLUDED.refresh_token,
       expires_at = EXCLUDED.expires_at, updated_at = now()`,
    [access, text(json.refresh_token), expiresIn]
  );
  return access;
}

/** A valid access token: the cached one, else a refreshed one, else a fresh password sign-in. */
async function accessToken(forceNew = false): Promise<string> {
  assertCanSignIn();
  const row = await db.one<TokenRow>(
    `SELECT access_token, refresh_token, expires_at > now() + make_interval(secs => $1) AS valid FROM courier_tokens WHERE courier = 'pathao'`,
    [EXPIRY_MARGIN_SECONDS]
  );
  if (row?.valid && !forceNew) return row.access_token;
  if (row?.refresh_token) {
    try {
      return await issueToken({ grant_type: "refresh_token", refresh_token: row.refresh_token });
    } catch {
      // fall through to a password sign-in
    }
  }
  return issueToken({ grant_type: "password", username: env("PATHAO_USERNAME"), password: env("PATHAO_PASSWORD") });
}

/** An authorised call; a 401-style refusal with a cached token retries once with a brand-new token. */
async function call(path: string, init: { method?: string; body?: unknown } = {}): Promise<Record<string, unknown>> {
  const run = async (token: string) => obj(await courierFetch(LABEL, api(path), { ...init, headers: { Authorization: `Bearer ${token}` } }));
  try {
    return await run(await accessToken());
  } catch (err) {
    if (err instanceof ApiError && err.message.includes("rejected the credentials")) return run(await accessToken(true));
    throw err;
  }
}

const positiveInt = (v: unknown, label: string): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1) throw new ApiError(`${LABEL}: ${label} must be a positive whole number.`, 400);
  return n;
};

/** `{ data: { data: [...] } }` (Pathao's list wrapper) -> the array. */
const list = (json: Record<string, unknown>): Record<string, unknown>[] => {
  const inner = obj(json.data).data;
  return Array.isArray(inner) ? inner.map(obj) : [];
};

export async function pathaoCities(): Promise<{ id: number; name: string }[]> {
  return list(await call("city-list")).map((c) => ({ id: num(c.city_id) ?? 0, name: text(c.city_name) ?? "" }));
}

export async function pathaoZones(cityId: number): Promise<{ id: number; name: string }[]> {
  return list(await call(`cities/${cityId}/zone-list`)).map((z) => ({ id: num(z.zone_id) ?? 0, name: text(z.zone_name) ?? "" }));
}

export async function pathaoAreas(zoneId: number): Promise<{ id: number; name: string; homeDelivery: boolean }[]> {
  return list(await call(`zones/${zoneId}/area-list`)).map((a) => ({
    id: num(a.area_id) ?? 0,
    name: text(a.area_name) ?? "",
    homeDelivery: a.home_delivery_available !== false,
  }));
}

export async function pathaoStores(): Promise<{ id: number; name: string; address: string | null }[]> {
  return list(await call("stores")).map((s) => ({ id: num(s.store_id) ?? 0, name: text(s.store_name) ?? "", address: text(s.store_address) }));
}

export const pathao: CourierProvider = {
  code: "pathao",
  label: LABEL,

  info(): CourierInfo {
    const missing = missingEnv(REQUIRED);
    return {
      code: "pathao",
      label: LABEL,
      configured: missing.length === 0,
      missing,
      webhookConfigured: !!env("PATHAO_WEBHOOK_SECRET"),
      supportsBalance: false,
      bookingFields: [
        { name: "cityId", label: "City", required: false, help: "Pathao city id (GET /admin-app/couriers/pathao/cities). Pathao can detect it from the address when left out." },
        { name: "zoneId", label: "Zone", required: false, help: "Pathao zone id of that city" },
        { name: "areaId", label: "Area", required: false, help: "Pathao area id of that zone" },
        { name: "deliveryType", label: "Delivery type", required: false, help: "normal (48 h, default) or on_demand (12 h)" },
      ],
    };
  },

  parseOptions(raw) {
    const cityId = positiveInt(raw.cityId, "city");
    const zoneId = positiveInt(raw.zoneId, "zone");
    const areaId = positiveInt(raw.areaId, "area");
    if (zoneId && !cityId) throw new ApiError(`${LABEL}: choose the city of the zone.`, 400);
    if (areaId && !zoneId) throw new ApiError(`${LABEL}: choose the zone of the area.`, 400);
    const deliveryType = raw.deliveryType ?? "normal";
    if (deliveryType !== "normal" && deliveryType !== "on_demand") throw new ApiError(`${LABEL}: delivery type must be normal or on_demand.`, 400);
    return { cityId, zoneId, areaId, deliveryType };
  },

  async book(input: BookingInput): Promise<BookingResult> {
    if (!env("PATHAO_STORE_ID")) throw new ApiError(`${LABEL} is not set up. Add PATHAO_STORE_ID to the environment (GET /admin-app/couriers/pathao/stores lists your stores).`, 400);
    const o = input.options;
    const json = await call("orders", {
      method: "POST",
      body: {
        store_id: Number(env("PATHAO_STORE_ID")),
        merchant_order_id: input.merchantRef,
        recipient_name: input.recipientName.slice(0, 100),
        recipient_phone: input.recipientPhone,
        recipient_address: input.recipientAddress.slice(0, 220).padEnd(10, " "),
        ...(o.cityId ? { recipient_city: o.cityId } : {}),
        ...(o.zoneId ? { recipient_zone: o.zoneId } : {}),
        ...(o.areaId ? { recipient_area: o.areaId } : {}),
        delivery_type: o.deliveryType === "on_demand" ? 12 : 48,
        item_type: 2, // parcel
        special_instruction: input.note?.slice(0, 255) ?? "",
        item_quantity: input.itemQuantity,
        item_weight: Math.min(10, Math.max(0.5, input.weightKg)),
        item_description: input.itemDescription?.slice(0, 255) ?? "",
        amount_to_collect: Math.round(input.codAmount),
      },
    });
    const data = obj(json.data);
    if (!text(data.consignment_id)) throw new ApiError(`${LABEL}: ${text(json.message) ?? "the parcel was not accepted."}`, 502);
    return {
      consignmentId: text(data.consignment_id),
      trackingCode: text(data.consignment_id),
      courierStatus: text(data.order_status) ?? "Pending",
      deliveryFee: num(data.delivery_fee),
      raw: json,
    };
  },

  async status(ref: ShipmentRef): Promise<StatusResult> {
    if (!ref.consignmentId) throw new ApiError(`${LABEL}: this shipment has no consignment id.`, 400);
    const json = await call(`orders/${encodeURIComponent(ref.consignmentId)}/info`);
    const data = obj(json.data);
    const status = text(data.order_status_slug) ?? text(data.order_status);
    if (!status) throw new ApiError(`${LABEL}: ${text(json.message) ?? "no status was returned for this parcel."}`, 502);
    return { courierStatus: status, raw: json };
  },

  trackingUrl(ref: ShipmentRef) {
    return ref.consignmentId
      ? `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(ref.consignmentId)}&phone=${encodeURIComponent(ref.phone)}`
      : null;
  },
};
