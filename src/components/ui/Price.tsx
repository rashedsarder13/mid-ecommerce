import { formatBdt } from "@/lib/currency";

export function Price({ amountBdt, className }: { amountBdt: number; className?: string }) {
  return <span className={className}>{formatBdt(amountBdt)}</span>;
}
