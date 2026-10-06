import { OrderStatus } from "@/lib/types";
import { orderStatusLabel, orderStatusStyle } from "@/lib/order-status";

export function OrderStatusBadge({ status, className = "" }: { status: OrderStatus; className?: string }) {
  const style = orderStatusStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${style.pill} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {orderStatusLabel(status)}
    </span>
  );
}
