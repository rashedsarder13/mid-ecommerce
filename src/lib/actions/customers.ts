"use server";

import { ApiError, publicApi } from "@/lib/server/api";
import { parseOrderAddress } from "@/lib/server/mappers";
import { isValidBangladeshPhone } from "@/lib/validation";

export type CustomerPrefill = { fullName: string; address: string };

/** Checkout autofill: previous customer details for a phone number (`GET /public/users/phone/:phone`). */
export async function findCustomerByPhoneAction(phone: string): Promise<CustomerPrefill | null> {
  const cleaned = phone.trim();
  if (!isValidBangladeshPhone(cleaned)) return null;
  try {
    const { data } = await publicApi<{ name: string | null; address: string | null }>(
      `/public/users/phone/${encodeURIComponent(cleaned)}`,
      { revalidate: 0 } // personal data: never share through the data cache
    );
    // The saved address can carry the last order's delivery note ("<address>\nNote: …"); only the address is prefilled.
    const { address } = parseOrderAddress(data.address ?? "");
    return { fullName: data.name?.trim() ?? "", address: address.trim() };
  } catch (err) {
    if (err instanceof ApiError) return null; // 404 = new customer
    throw err;
  }
}
