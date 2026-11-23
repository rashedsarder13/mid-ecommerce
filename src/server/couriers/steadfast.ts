// Steadfast Courier (packzy) merchant API: https://portal.packzy.com/api/v1 (header auth with Api-Key and
// Secret-Key). Booking: POST /create_order. Status: GET /status_by_cid/:id (or by invoice / tracking code).
// Balance: GET /get_balance. Steadfast pushes status changes to a webhook (src/server/shipping/webhooks.ts).
import { ApiError } from "@/server/http";
import { courierFetch, env, missingEnv, num, obj, text } from "@/server/couriers/http";
import type { BookingInput, BookingResult, CourierInfo, CourierProvider, ShipmentRef, StatusResult } from "@/server/couriers/types";

const LABEL = "Steadfast";
const REQUIRED = ["STEADFAST_API_KEY", "STEADFAST_SECRET_KEY"];
const DEFAULT_BASE = "https://portal.packzy.com/api/v1";

const base = () => (env("STEADFAST_BASE_URL") || DEFAULT_BASE).replace(/\/+$/, "");

function headers(): Record<string, string> {
  const missing = missingEnv(REQUIRED);
  if (missing.length) throw new ApiError(`${LABEL} is not set up. Add ${missing.join(", ")} to the environment.`, 400);
  return { "Api-Key": env("STEADFAST_API_KEY"), "Secret-Key": env("STEADFAST_SECRET_KEY") };
}

export const steadfast: CourierProvider = {
  code: "steadfast",
  label: LABEL,

  info(): CourierInfo {
    const missing = missingEnv(REQUIRED);
    return {
      code: "steadfast",
      label: LABEL,
      configured: missing.length === 0,
      missing,
      webhookConfigured: !!env("STEADFAST_WEBHOOK_TOKEN"),
      supportsBalance: true,
      bookingFields: [
        { name: "deliveryType", label: "Delivery type", required: false, help: "home (default) or point (pickup from a Steadfast point)" },
      ],
    };
  },

  parseOptions(raw) {
    const type = raw.deliveryType ?? "home";
    if (type !== "home" && type !== "point") throw new ApiError("Steadfast delivery type must be home or point.", 400);
    return { deliveryType: type };
  },

  async book(input: BookingInput): Promise<BookingResult> {
    const json = obj(
      await courierFetch(LABEL, `${base()}/create_order`, {
        method: "POST",
        headers: headers(),
        body: {
          invoice: input.merchantRef,
          recipient_name: input.recipientName.slice(0, 100),
          recipient_phone: input.recipientPhone,
          recipient_address: input.recipientAddress.slice(0, 250),
          cod_amount: Math.round(input.codAmount),
          note: input.note?.slice(0, 500) ?? "",
          item_description: input.itemDescription?.slice(0, 500) ?? "",
          total_lot: input.itemQuantity,
          delivery_type: input.options.deliveryType === "point" ? 1 : 0,
        },
      })
    );
    const consignment = obj(json.consignment);
    if (num(json.status) !== 200 || !text(consignment.consignment_id)) {
      throw new ApiError(`${LABEL}: ${text(json.message) ?? "the parcel was not accepted."}`, 502);
    }
    return {
      consignmentId: text(consignment.consignment_id),
      trackingCode: text(consignment.tracking_code),
      courierStatus: text(consignment.status) ?? "in_review",
      deliveryFee: null,
      raw: json,
    };
  },

  async status(ref: ShipmentRef): Promise<StatusResult> {
    const path = ref.consignmentId
      ? `status_by_cid/${encodeURIComponent(ref.consignmentId)}`
      : ref.trackingCode
        ? `status_by_trackingcode/${encodeURIComponent(ref.trackingCode)}`
        : `status_by_invoice/${encodeURIComponent(ref.merchantRef)}`;
    const json = obj(await courierFetch(LABEL, `${base()}/${path}`, { headers: headers() }));
    const status = text(json.delivery_status);
    if (!status) throw new ApiError(`${LABEL}: ${text(json.message) ?? "no status was returned for this parcel."}`, 502);
    return { courierStatus: status, raw: json };
  },

  trackingUrl(ref: ShipmentRef) {
    return ref.trackingCode ? `https://steadfast.com.bd/t/${encodeURIComponent(ref.trackingCode)}` : null;
  },

  async balance() {
    const json = obj(await courierFetch(LABEL, `${base()}/get_balance`, { headers: headers() }));
    const balance = num(json.current_balance);
    if (balance === null) throw new ApiError(`${LABEL}: the balance could not be read.`, 502);
    return balance;
  },
};
