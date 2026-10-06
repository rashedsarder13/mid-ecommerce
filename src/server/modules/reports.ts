// GET /admin-app/reports/dashboard — the admin home page figures (DashboardReport in src/lib/repository.ts).
//
// Definitions (design spec §4):
//  - "last N days" and the sales periods are Asia/Dhaka calendar days that include today, so `days=7` and
//    `salesOverview.last7Days` cover the same window.
//  - `summaryCards.totalOrders` counts orders of every status in that window; `totalSoldAmount` sums the
//    non-void ones (cancelled and returned orders are not revenue).
//  - `salesOverview` periods only count non-void orders; `avgOrderValue` is rounded to 2 decimals (0 without orders).
import { db } from "@/server/db";
import { ApiError, type Query, type Route } from "@/server/http";
import { BUSINESS_TZ } from "@/server/sales/filters";
import { emptyStatusCounts, isOrderStatus, isVoidStatus, sqlStatusList, VOID_STATUSES } from "@/server/sales/status";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;
const TOP_PRODUCTS = 5;
const RECENT_ORDERS = 6;
const NOT_VOID = `o.order_status NOT IN ${sqlStatusList(VOID_STATUSES)}`;

function parseDays(query: Query): number {
  const raw = query.days?.trim();
  if (!raw) return DEFAULT_DAYS;
  const days = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
    throw new ApiError(`days must be a whole number from 1 to ${MAX_DAYS}.`, 400);
  }
  return days;
}

const toCents = (numeric: string): number => Math.round(Number(numeric) * 100);

type SalesPeriod = { revenue: number; orders: number; avgOrderValue: number };

/** Business-day boundaries as timestamptz expressions, computed from the current Dhaka calendar day. */
const BOUNDS_CTE = `WITH t AS (SELECT date_trunc('day', now() AT TIME ZONE '${BUSINESS_TZ}') AS d)`;
const dayStart = (offsetDays: number) => `((t.d + make_interval(days => ${Math.trunc(offsetDays)})) AT TIME ZONE '${BUSINESS_TZ}')`;

async function salesOverview(): Promise<Record<"today" | "yesterday" | "last7Days" | "last30Days", SalesPeriod>> {
  const today = dayStart(0);
  const tomorrow = dayStart(1);
  const periods = {
    today: `o.created_at >= ${today}`,
    yesterday: `o.created_at >= ${dayStart(-1)} AND o.created_at < ${today}`,
    last7Days: `o.created_at >= ${dayStart(-6)}`,
    last30Days: `o.created_at >= ${dayStart(-29)}`,
  };
  const columns = Object.entries(periods)
    .map(
      ([key, cond]) => `
        count(*) FILTER (WHERE ${cond})::int AS "${key}_orders",
        COALESCE(sum(o.total_amount) FILTER (WHERE ${cond}), 0)::float8 AS "${key}_revenue",
        COALESCE(round(sum(o.total_amount) FILTER (WHERE ${cond}) / NULLIF(count(*) FILTER (WHERE ${cond}), 0), 2), 0)::float8 AS "${key}_avg"`
    )
    .join(",");
  const [row] = await db.query<Record<string, number>>(
    `${BOUNDS_CTE}
     SELECT ${columns}
       FROM t LEFT JOIN orders o ON o.created_at >= ${dayStart(-29)} AND o.created_at < ${tomorrow} AND ${NOT_VOID}`
  );
  const period = (key: keyof typeof periods): SalesPeriod => ({
    revenue: row[`${key}_revenue`],
    orders: row[`${key}_orders`],
    avgOrderValue: row[`${key}_avg`],
  });
  return { today: period("today"), yesterday: period("yesterday"), last7Days: period("last7Days"), last30Days: period("last30Days") };
}

async function rangeFigures(days: number) {
  const rows = await db.query<{ status: string; n: number; amount: string }>(
    `${BOUNDS_CTE}
     SELECT o.order_status AS status, count(*)::int AS n, COALESCE(sum(o.total_amount), 0)::text AS amount
       FROM t JOIN orders o ON o.created_at >= ((t.d - make_interval(days => $1::int - 1)) AT TIME ZONE '${BUSINESS_TZ}')
                          AND o.created_at < ${dayStart(1)}
      GROUP BY o.order_status`,
    [days]
  );
  const statuses = emptyStatusCounts();
  let total = 0;
  let soldCents = 0;
  for (const r of rows) {
    if (!isOrderStatus(r.status)) continue;
    statuses[r.status] = r.n;
    total += r.n;
    if (!isVoidStatus(r.status)) soldCents += toCents(r.amount);
  }
  return { total, statuses, sold: soldCents / 100 };
}

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/admin-app/reports/dashboard",
    auth: "admin",
    async handler(ctx) {
      const days = parseDays(ctx.query);
      const [range, overview, counts, topProducts, recentOrders] = await Promise.all([
        rangeFigures(days),
        salesOverview(),
        db.one<{ products: number; customers: number }>(
          "SELECT (SELECT count(*) FROM products)::int AS products, (SELECT count(*) FROM customers)::int AS customers"
        ),
        db.query(
          `SELECT p.id, p.name, COALESCE(NULLIF(p.thumbnail_image, ''), NULLIF(p.gallery_images[1], '')) AS "thumbnailImage",
                  p.sold_count AS "soldCount", COALESCE(v.min_price, 0)::float8 AS "minPrice", COALESCE(v.max_price, 0)::float8 AS "maxPrice"
             FROM products p
             LEFT JOIN LATERAL (
               SELECT min(pv.sale_price) AS min_price, max(pv.sale_price) AS max_price FROM product_variants pv WHERE pv.product_id = p.id
             ) v ON true
            WHERE p.sold_count > 0
            ORDER BY p.sold_count DESC, p.created_at DESC, p.id
            LIMIT ${TOP_PRODUCTS}`
        ),
        db.query(
          `SELECT o.id, o.invoice_id AS "invoiceId", o.serial_id AS "serialId", o.order_name AS "orderName",
                  o.total_amount::float8 AS "totalAmount", o.order_status AS "orderStatus", o.payment_status AS "paymentStatus",
                  iso(o.created_at) AS "createdAt"
             FROM orders o ORDER BY o.created_at DESC, o.serial_id DESC LIMIT ${RECENT_ORDERS}`
        ),
      ]);

      return {
        data: {
          summaryCards: {
            totalOrders: range.total,
            totalSoldAmount: range.sold,
            totalProducts: counts?.products ?? 0,
            totalCustomers: counts?.customers ?? 0,
            rangeInDays: days,
          },
          salesOverview: overview,
          topProducts,
          recentOrders,
          orderStatusSummary: { total: range.total, statuses: range.statuses },
        },
      };
    },
  },
];
