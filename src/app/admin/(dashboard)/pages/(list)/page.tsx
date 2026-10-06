import Link from "next/link";
import { ExternalLink, FileText } from "lucide-react";
import { listAdminPages } from "@/lib/repository";
import { POLICY_PAGES } from "@/lib/pages";

export const metadata = { title: "Pages — Admin" };

export default async function AdminPagesPage() {
  const saved = await listAdminPages();
  const bySlug = new Map(saved.map((p) => [p.slug, p]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Pages</h1>
        <p className="text-sm text-black/50 mt-1 max-w-2xl">
          The policy pages linked in the store footer. Pages that have not been edited show their default text.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {POLICY_PAGES.map((policy) => {
          const page = bySlug.get(policy.slug);
          const published = !!page?.details.trim();
          return (
            <div key={policy.slug} className="surface rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand" aria-hidden="true">
                  <FileText size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-semibold">{page?.name || policy.title}</h2>
                    {published ? (
                      <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-800 ring-1 ring-inset ring-green-200">
                        Published
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                        Default text
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-black/50 mt-1">{policy.summary}</p>
                  {page?.updatedAt && published && (
                    <p className="text-xs text-black/40 mt-1">Last updated {new Date(page.updatedAt).toLocaleString()}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-sand pt-3">
                <a
                  href={policy.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs font-medium text-black/50 hover:text-brand"
                >
                  {policy.path} <ExternalLink size={12} />
                </a>
                <Link
                  href={`/admin/pages/${policy.slug}`}
                  className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark"
                >
                  Edit Page
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
