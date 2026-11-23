// Courier registry. Credentials come from environment variables (see .env.example), never from the database,
// so a leaked database dump does not leak courier API keys.
import { pathao } from "@/server/couriers/pathao";
import { redx } from "@/server/couriers/redx";
import { steadfast } from "@/server/couriers/steadfast";
import type { ApiCourierCode, CourierProvider } from "@/server/couriers/types";

export const PROVIDERS: Record<ApiCourierCode, CourierProvider> = { steadfast, pathao, redx };

export const COURIER_LABELS: Record<string, string> = { steadfast: "Steadfast", pathao: "Pathao", redx: "RedX", manual: "Other courier" };

export const provider = (code: string): CourierProvider | null => (Object.hasOwn(PROVIDERS, code) ? PROVIDERS[code as ApiCourierCode] : null);

export const courierInfos = () => Object.values(PROVIDERS).map((p) => p.info());
