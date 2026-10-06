import { revalidatePath, revalidateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/server/api";

/** Drop cached backend responses and re-render pages after an admin write. */
export function revalidateStorefront() {
  revalidateTag(STOREFRONT_TAG, { expire: 0 });
  revalidatePath("/", "layout");
}
