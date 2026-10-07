// Customer endpoints: the admin list with order statistics and the checkout phone lookup.
// Customers are created by orders (see orders.ts) and keyed by phone number.
import { db } from "@/server/db";
import { ApiError, pagination, parsePaging, type Route } from "@/server/http";
import { hitRateLimit } from "@/server/rate-limit";
import { escapeLike } from "@/server/sales/filters";
import { DELIVERED_STATUSES, RUNNING_STATUSES, VOID_STATUSES, sqlStatusList } from "@/server/sales/status";

const PHONE_RE = /^01[3-9]\d{8}$/;

type CustomerJson = {
  id: string;
  name: string | null;
  phone: string;
  address: string | null;
  totalDeliveredOrders: number;
  totalOrderAmount: number;
  totalCancelledOrders: number;
  totalRunningOrders: number;
};

const DELIVERED = sqlStatusList(DELIVERED_STATUSES);
const VOID = sqlStatusList(VOID_STATUSES);
const RUNNING = sqlStatusList(RUNNING_STATUSES);

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/admin-app/users/customers",
    auth: "admin",
    async handler(ctx) {
      const { page, limit, offset } = parsePaging(ctx.query);
      const params: unknown[] = [];
      let where = "";
      const search = ctx.query.search?.trim();
      if (search) {
        if (search.length > 100) throw new ApiError("Search must be 100 characters or fewer.", 400);
        params.push(`%${escapeLike(search)}%`);
        where = `WHERE (c.name ILIKE $1 ESCAPE '\\' OR c.phone ILIKE $1 ESCAPE '\\')`;
      }

      const [count, rows] = await Promise.all([
        db.query<{ n: number }>(`SELECT count(*)::int AS n FROM customers c ${where}`, params),
        db.query<CustomerJson>(
          // Orders count for the customer they are linked to; an order that lost its link (customer_id NULL)
          // still counts when its phone number matches a customer.
          `WITH stats AS (
             SELECT COALESCE(o.customer_id, k.id) AS customer_id,
                    count(*) FILTER (WHERE o.order_status IN ${DELIVERED})::int AS delivered,
                    COALESCE(sum(o.total_amount) FILTER (WHERE o.order_status IN ${DELIVERED}), 0)::float8 AS amount,
                    count(*) FILTER (WHERE o.order_status IN ${VOID})::int AS voided,
                    count(*) FILTER (WHERE o.order_status IN ${RUNNING})::int AS running,
                    max(o.created_at) AS last_order_at
               FROM orders o
               LEFT JOIN customers k ON o.customer_id IS NULL AND k.phone = o.order_phone
              WHERE o.customer_id IS NOT NULL OR k.id IS NOT NULL
              GROUP BY COALESCE(o.customer_id, k.id)
           )
           SELECT c.id, c.name, c.phone, c.address,
                  COALESCE(s.delivered, 0) AS "totalDeliveredOrders",
                  COALESCE(s.amount, 0) AS "totalOrderAmount",
                  COALESCE(s.voided, 0) AS "totalCancelledOrders",
                  COALESCE(s.running, 0) AS "totalRunningOrders"
             FROM customers c
             LEFT JOIN stats s ON s.customer_id = c.id
             ${where}
            ORDER BY s.last_order_at DESC NULLS LAST, c.created_at DESC, c.id
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          [...params, limit, offset]
        ),
      ]);
      return { data: rows, pagination: pagination(count[0].n, page, limit) };
    },
  },
  {
    method: "GET",
    pattern: "/public/users/phone/:phone",
    auth: "public",
    async handler(ctx) {
      if (await hitRateLimit("phone-lookup", ctx.ip ?? "unknown", { limit: 20, windowSeconds: 10 * 60 })) {
        throw new ApiError("Too many attempts. Please try again later.", 429);
      }
      const phone = ctx.params.phone.trim();
      const customer = PHONE_RE.test(phone)
        ? await db.one<{ name: string | null; address: string | null }>("SELECT name, address FROM customers WHERE phone = $1", [phone])
        : null;
      if (!customer) throw new ApiError("Not found.", 404);
      return { data: { name: customer.name, address: customer.address } };
    },
  },
];
