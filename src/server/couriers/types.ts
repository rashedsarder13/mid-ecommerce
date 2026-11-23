// The contract every courier integration implements (Steadfast, Pathao, RedX). The shipping service
// (src/server/shipping/service.ts) only talks to couriers through this interface.

export const COURIER_CODES = ["steadfast", "pathao", "redx", "manual"] as const;
export type CourierCode = (typeof COURIER_CODES)[number];
export type ApiCourierCode = Exclude<CourierCode, "manual">;

export const isCourierCode = (v: unknown): v is CourierCode => typeof v === "string" && (COURIER_CODES as readonly string[]).includes(v);

/** What the shop sends to a courier when booking a parcel. */
export type BookingInput = {
  /** Merchant reference shown on the courier's side (our invoice id, with a suffix on a re-booking). */
  merchantRef: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  /** Cash the rider collects, whole BDT (0 for prepaid orders). */
  codAmount: number;
  /** Declared value of the goods (used by RedX). */
  declaredValue: number;
  note: string | null;
  itemDescription: string | null;
  itemQuantity: number;
  weightKg: number;
  /** Courier-specific fields, already validated by the provider's `parseOptions`. */
  options: Record<string, unknown>;
};

export type BookingResult = {
  consignmentId: string | null;
  trackingCode: string | null;
  /** The courier's own status wording at booking time, e.g. "in_review". */
  courierStatus: string;
  deliveryFee: number | null;
  raw: unknown;
};

export type StatusResult = {
  courierStatus: string;
  deliveryFee?: number | null;
  message?: string | null;
  raw: unknown;
};

export type ShipmentRef = { consignmentId: string | null; trackingCode: string | null; merchantRef: string; phone: string };

export type CourierInfo = {
  code: CourierCode;
  label: string;
  configured: boolean;
  /** Env vars still missing (names only, never values). */
  missing: string[];
  /** Whether the webhook secret is set, so the courier can push status updates. */
  webhookConfigured: boolean;
  supportsBalance: boolean;
  /** Courier-specific booking fields, described for admin UIs and API clients. */
  bookingFields: { name: string; label: string; required: boolean; help?: string }[];
};

export interface CourierProvider {
  code: ApiCourierCode;
  label: string;
  info(): CourierInfo;
  /** Validates the courier-specific part of a booking request (throws ApiError 400). */
  parseOptions(raw: Record<string, unknown>): Record<string, unknown>;
  book(input: BookingInput): Promise<BookingResult>;
  status(ref: ShipmentRef): Promise<StatusResult>;
  trackingUrl(ref: ShipmentRef): string | null;
  balance?(): Promise<number>;
}
