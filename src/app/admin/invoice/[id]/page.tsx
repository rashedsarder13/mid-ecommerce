import { redirect } from "next/navigation";

/** Old single-invoice URL: invoices are now printed as delivery slips (4 per A4) from /admin/invoices. */
export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const [{ id }, { print }] = await Promise.all([params, searchParams]);
  const next = new URLSearchParams({ ids: id, back: `/admin/orders/${id}` });
  if (print === "1") next.set("print", "1");
  redirect(`/admin/invoices?${next}`);
}
