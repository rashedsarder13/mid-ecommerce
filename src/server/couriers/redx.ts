// RedX open API: production https://openapi.redx.com.bd/v1.0.0-beta, sandbox
// https://sandbox.redx.com.bd/v1.0.0-beta. Header `API-ACCESS-TOKEN: Bearer <token>`. Booking: POST /parcel
// (needs a RedX delivery area). Status: GET /parcel/info/:trackingId. Areas: GET /areas. RedX pushes status
// changes to a webhook URL that carries our token in its query string.
import { ApiError } from "@/server/http";
import { courierFetch, env, missingEnv, num, obj, text } from "@/server/couriers/http";
import type { BookingInput, BookingResult, CourierInfo, CourierProvider, ShipmentRef, StatusResult } from "@/server/couriers/types";

const LABEL = "RedX";
const REQUIRED = ["REDX_API_TOKEN"];
const DEFAULT_BASE = "https://openapi.redx.com.bd/v1.0.0-beta";

const base = () => (env("REDX_BASE_URL") || DEFAULT_BASE).replace(/\/+$/, "");

function headers(): Record<string, string> {
  const missing = missingEnv(REQUIRED);
  if (missing.length) throw new ApiError(`${LABEL} is not set up. Add ${missing.join(", ")} to the environment.`, 400);
  const token = env("REDX_API_TOKEN");
  return { "API-ACCESS-TOKEN": /^Bearer\s/i.test(token) ? token : `Bearer ${token}` };
}

export async function redxAreas(filter: { district?: string; postCode?: string } = {}): Promise<
  { id: number; name: string; postCode: string | null; district: string | null; division: string | null }[]
> {
  const qs = new URLSearchParams();
  if (filter.postCode) qs.set("post_code", filter.postCode);
  else if (filter.district) qs.set("district_name", filter.district);
  const json = obj(await courierFetch(LABEL, `${base()}/areas${qs.size ? `?${qs}` : ""}`, { headers: headers() }));
  const areas = Array.isArray(json.areas) ? json.areas.map(obj) : [];
  return areas.map((a) => ({
    id: num(a.id) ?? 0,
    name: text(a.name) ?? "",
    postCode: text(a.post_code),
    district: text(a.district_name),
    division: text(a.division_name),
  }));
}

export const redx: CourierProvider = {
  code: "redx",
  label: LABEL,

  info(): CourierInfo {
    const missing = missingEnv(REQUIRED);
    return {
      code: "redx",
      label: LABEL,
      configured: missing.length === 0,
      missing,
      webhookConfigured: !!env("REDX_WEBHOOK_TOKEN"),
      supportsBalance: false,
      bookingFields: [
        { name: "areaId", label: "Delivery area", required: true, help: "RedX area id (GET /admin-app/couriers/redx/areas)" },
        { name: "areaName", label: "Area name", required: true, help: "The name of that RedX area" },
      ],
    };
  },

  parseOptions(raw) {
    const areaId = typeof raw.areaId === "string" ? Number(raw.areaId) : raw.areaId;
    if (typeof areaId !== "number" || !Number.isInteger(areaId) || areaId < 1) throw new ApiError(`${LABEL} needs a delivery area (areaId).`, 400);
    const areaName = typeof raw.areaName === "string" ? raw.areaName.trim() : "";
    if (!areaName || areaName.length > 100) throw new ApiError(`${LABEL} needs the delivery area name (areaName).`, 400);
    return { areaId, areaName };
  },

  async book(input: BookingInput): Promise<BookingResult> {
    const json = obj(
      await courierFetch(LABEL, `${base()}/parcel`, {
        method: "POST",
        headers: headers(),
        body: {
          customer_name: input.recipientName.slice(0, 100),
          customer_phone: input.recipientPhone,
          delivery_area: input.options.areaName,
          delivery_area_id: input.options.areaId,
          customer_address: input.recipientAddress.slice(0, 250),
          merchant_invoice_id: input.merchantRef,
          cash_collection_amount: String(Math.round(input.codAmount)),
          parcel_weight: Math.round(Math.max(0.1, input.weightKg) * 1000), // grams
          instruction: input.note?.slice(0, 255) ?? "",
          value: Math.round(input.declaredValue),
          parcel_details_json: input.itemDescription ? [{ name: input.itemDescription.slice(0, 100), category: "general", value: Math.round(input.declaredValue) }] : [],
        },
      })
    );
    const trackingId = text(json.tracking_id);
    if (!trackingId) throw new ApiError(`${LABEL}: ${text(json.message) ?? "the parcel was not accepted."}`, 502);
    return { consignmentId: trackingId, trackingCode: trackingId, courierStatus: "pickup-pending", deliveryFee: null, raw: json };
  },

  async status(ref: ShipmentRef): Promise<StatusResult> {
    const id = ref.trackingCode ?? ref.consignmentId;
    if (!id) throw new ApiError(`${LABEL}: this shipment has no tracking id.`, 400);
    const json = obj(await courierFetch(LABEL, `${base()}/parcel/info/${encodeURIComponent(id)}`, { headers: headers() }));
    const parcel = obj(json.parcel);
    const status = text(parcel.status);
    if (!status) throw new ApiError(`${LABEL}: ${text(json.message) ?? "no status was returned for this parcel."}`, 502);
    return { courierStatus: status, deliveryFee: num(parcel.charge), raw: json };
  },

  trackingUrl(ref: ShipmentRef) {
    const id = ref.trackingCode ?? ref.consignmentId;
    return id ? `https://redx.com.bd/track-parcel/?trackingId=${encodeURIComponent(id)}` : null;
  },
};
