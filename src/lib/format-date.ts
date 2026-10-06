// Admin dates are shown in Bangladesh time, identically on the server and in the browser (no hydration drift).
const TIME_ZONE = "Asia/Dhaka";

function dateParts(iso: string, options: Intl.DateTimeFormatOptions): Record<string, string> | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, ...options }).formatToParts(date);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** e.g. "29-Sep-2026" */
export function formatDate(iso: string): string {
  const p = dateParts(iso, { day: "2-digit", month: "short", year: "numeric" });
  return p ? `${p.day}-${p.month}-${p.year}` : "—";
}

/** e.g. "05:40 PM" */
export function formatTime(iso: string): string {
  const p = dateParts(iso, { hour: "2-digit", minute: "2-digit", hour12: true });
  return p ? `${p.hour}:${p.minute} ${p.dayPeriod}` : "—";
}

/** e.g. "29-Sep-2026, 05:40:32 PM" */
export function formatDateTime(iso: string): string {
  const p = dateParts(iso, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
  return p ? `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute}:${p.second} ${p.dayPeriod}` : "—";
}
