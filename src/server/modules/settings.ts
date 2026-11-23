// Store settings (a single row): contact details, logo and the home-page hero slides ("sliders").
import { db } from "@/server/db";
import { ApiError, bodyObject, str, type HandlerResult, type Route } from "@/server/http";

/** The JSON shape of the settings row (matches `BackendSetting` in src/lib/server/mappers.ts). */
export type SettingJson = {
  logo: string | null;
  sliders: { image: string; url?: string }[] | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  /** Stock at or below this counts as low (variants can override it). */
  lowStockThreshold: number;
};

const SELECT = 'logo, sliders, phone, email, address, low_stock_threshold AS "lowStockThreshold"';
const MAX_SLIDERS = 20;

async function loadSettings(): Promise<HandlerResult> {
  return { data: await db.one<SettingJson>(`SELECT ${SELECT} FROM settings WHERE id = 1`) };
}

/** `sliders`: an array of { image: non-empty string, url?: string } (max 20), or null to clear. */
function parseSliders(value: unknown): { image: string; url?: string }[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) throw new ApiError("Sliders must be a list of slides.", 400);
  if (value.length > MAX_SLIDERS) throw new ApiError(`You can have at most ${MAX_SLIDERS} slides.`, 400);
  return value.map((item, i) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new ApiError(`Slide ${i + 1} is invalid.`, 400);
    const o = item as Record<string, unknown>;
    const image = str(o, "image", { required: true, max: 500, label: `Slide ${i + 1} image` })!;
    const url = str(o, "url", { max: 500, label: `Slide ${i + 1} link` });
    return url ? { image, url } : { image };
  });
}

/** Optional text column: "" or null clears it (stored as NULL); `undefined` = not sent. */
function textField(o: Record<string, unknown>, key: string, max: number, label: string): string | null | undefined {
  if (!(key in o)) return undefined;
  if (o[key] === null) return null;
  return str(o, key, { max, label }) || null;
}

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/user-app/settings",
    auth: "public",
    handler: loadSettings,
  },
  {
    method: "GET",
    pattern: "/admin-app/settings",
    auth: "admin",
    handler: loadSettings,
  },
  {
    // Partial upsert: only the fields present in the body change, and the row is created on first use.
    method: "PATCH",
    pattern: "/admin-app/settings",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const fields: [column: string, value: unknown][] = [];
      const add = (column: string, value: unknown) => {
        if (value !== undefined) fields.push([column, value]);
      };

      add("logo", textField(body, "logo", 500, "Logo"));
      add("phone", textField(body, "phone", 50, "Phone"));
      const email = textField(body, "email", 254, "Email");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError("Enter a valid email address.", 400);
      add("email", email);
      add("address", textField(body, "address", 500, "Address"));
      if ("lowStockThreshold" in body) {
        const t = body.lowStockThreshold;
        if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t > 100_000) {
          throw new ApiError("Low-stock threshold must be a whole number from 0 to 100000.", 400);
        }
        add("low_stock_threshold", t);
      }
      if ("sliders" in body) {
        const sliders = parseSliders(body.sliders);
        add("sliders", sliders === null ? null : JSON.stringify(sliders));
      }

      if (fields.length === 0) return loadSettings();
      const columns = fields.map(([column]) => column); // literals above, never user input
      const placeholders = fields.map(([column], i) => (column === "sliders" ? `$${i + 1}::jsonb` : `$${i + 1}`));
      const rows = await db.query<SettingJson>(
        `INSERT INTO settings (id, ${columns.join(", ")}) VALUES (1, ${placeholders.join(", ")})
         ON CONFLICT (id) DO UPDATE SET ${columns.map((c) => `${c} = EXCLUDED.${c}`).join(", ")}, updated_at = now()
         RETURNING ${SELECT}`,
        fields.map(([, value]) => value)
      );
      return { data: rows[0], message: "Settings saved." };
    },
  },
];
