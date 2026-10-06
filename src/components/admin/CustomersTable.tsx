import { Customer } from "@/lib/types";
import { formatBdt } from "@/lib/currency";

const PILL = "inline-flex min-w-7 justify-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset";
const ZERO = "bg-black/[0.03] text-black/40 ring-black/10";

function Count({ n, tone }: { n: number; tone: string }) {
  return <span className={`${PILL} ${n === 0 ? ZERO : tone}`}>{n}</span>;
}

export function CustomersTable({ customers, startIndex = 0 }: { customers: Customer[]; startIndex?: number }) {
  return (
    <div className="surface rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-2 w-12">#</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Phone</th>
              <th className="py-3 px-4">Address</th>
              <th className="py-3 px-4 text-center">Running</th>
              <th className="py-3 px-4 text-center">Delivered</th>
              <th className="py-3 px-4 text-center">Cancelled</th>
              <th className="py-3 px-4 text-right whitespace-nowrap font-medium">Total Spent</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c, i) => (
              <tr key={c.id} className="border-b border-sand/60 last:border-b-0 hover:bg-cream/50">
                <td className="py-3 pl-4 pr-2 w-12 text-black/50">{startIndex + i + 1}</td>
                <td className="py-3 px-4 font-medium">{c.name}</td>
                <td className="py-3 px-4 whitespace-nowrap">
                  {c.phone ? (
                    <a href={`tel:${c.phone}`} className="hover:text-brand">
                      {c.phone}
                    </a>
                  ) : (
                    <span className="text-black/30">—</span>
                  )}
                </td>
                <td className="py-3 px-4">
                  {c.address ? (
                    <span className="line-clamp-2 max-w-xs text-black/70" title={c.address}>
                      {c.address}
                    </span>
                  ) : (
                    <span className="text-black/30">—</span>
                  )}
                </td>
                <td className="py-3 px-4 text-center">
                  <Count n={c.runningOrders} tone="bg-amber-50 text-amber-800 ring-amber-200" />
                </td>
                <td className="py-3 px-4 text-center">
                  <Count n={c.deliveredOrders} tone="bg-teal-50 text-teal-800 ring-teal-200" />
                </td>
                <td className="py-3 px-4 text-center">
                  <Count n={c.cancelledOrders} tone="bg-red-50 text-red-700 ring-red-200" />
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap font-medium">{formatBdt(c.totalSpent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
