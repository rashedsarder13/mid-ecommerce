/** Every price in the store is in Bangladeshi Taka (BDT). */
export function formatBdt(amountBdt: number): string {
  return `৳${Math.round(amountBdt).toLocaleString("en-US")}`;
}
