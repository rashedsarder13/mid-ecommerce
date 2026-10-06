import type { Metadata } from "next";
import { getPageBySlug } from "@/lib/repository";
import { getPolicyPage } from "@/lib/pages";
import { RichContent } from "@/components/common/RichContent";
import { sanitizeRichHtml } from "@/lib/server/sanitize";

/**
 * A policy page: the content saved under Admin → Pages (backend `/user-app/pages/:slug`),
 * or the page's default copy until something is saved.
 */
export async function StaticPage({ slug }: { slug: string }) {
  const policy = getPolicyPage(slug);
  const page = await getPageBySlug(slug).catch(() => null);
  const title = page?.name || policy?.title || "";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6">{title}</h1>
      <RichContent html={sanitizeRichHtml(page?.details || policy?.defaultHtml)} className="text-sm text-black/70 leading-relaxed" />
    </div>
  );
}

export async function staticPageMetadata(slug: string): Promise<Metadata> {
  const page = await getPageBySlug(slug).catch(() => null);
  // The root layout's title template appends " — Sutora".
  return { title: page?.name || getPolicyPage(slug)?.title || "Information" };
}
