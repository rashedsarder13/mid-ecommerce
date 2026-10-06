"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import type { CmsPage } from "@/lib/repository";
import type { PolicyPage } from "@/lib/pages";
import { deletePageAction, savePageAction } from "@/lib/actions/pages";
import { alertDialog, confirmDialog } from "@/lib/store/dialog";
import { FieldError } from "@/components/ui/FieldError";

// Tiptap is heavy; load it only when the form renders (client-only, it needs the DOM).
const RichTextEditor = dynamic(() => import("@/components/admin/RichTextEditor").then((m) => m.RichTextEditor), {
  ssr: false,
  loading: () => <div className="min-h-[268px] rounded-xl border border-sand skeleton" aria-busy="true" />,
});

const hasText = (html: string) => /<(img|hr|table)\b/i.test(html) || html.replace(/<[^>]*>/g, "").trim() !== "";

export function PageForm({ policy, page }: { policy: PolicyPage; page: CmsPage | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState(page?.name || policy.title);
  // Unsaved pages start from the default text the storefront is showing now.
  const [details, setDetails] = useState(page?.details || policy.defaultHtml);
  const [errors, setErrors] = useState<{ title?: string; details?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const found: typeof errors = {};
    if (!title.trim()) found.title = "Page title is required.";
    if (!hasText(details)) found.details = "Page content is required.";
    setErrors(found);
    if (Object.keys(found).length) return;

    startTransition(async () => {
      const result = await savePageAction({ slug: policy.slug, name: title, details });
      if (!result.ok) {
        setServerError(result.error ?? "Failed to save the page.");
        return;
      }
      router.push("/admin/pages");
      router.refresh();
    });
  }

  async function handleReset() {
    if (!page) return;
    const ok = await confirmDialog({
      title: "Reset to default text?",
      message: `Your saved ${policy.title} will be removed and the store will show the default text again.`,
      confirmLabel: "Reset Page",
      tone: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deletePageAction(page.id);
      if (!result.ok) {
        await alertDialog({ title: "Couldn't reset the page", message: result.error, tone: "danger" });
        return;
      }
      router.push("/admin/pages");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6 max-w-3xl">
      <div className="surface rounded-2xl p-5 flex flex-col gap-4">
        <div>
          <label htmlFor="page-title" className="block text-sm font-medium mb-1">
            Page Title *
          </label>
          <input
            id="page-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors((x) => ({ ...x, title: undefined }));
            }}
            placeholder={`e.g. ${policy.title}`}
            aria-invalid={!!errors.title}
            className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${
              errors.title ? "border-red-400" : "border-sand"
            }`}
          />
          <FieldError message={errors.title} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Content *</label>
          <RichTextEditor
            value={details}
            onChange={(html) => {
              setDetails(html);
              setErrors((x) => ({ ...x, details: undefined }));
            }}
            placeholder={`Write the ${policy.title.toLowerCase()}...`}
          />
          <FieldError message={errors.details} />
          <p className="text-xs text-black/50 mt-1">
            Shown at{" "}
            <a href={policy.path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-brand hover:underline">
              {policy.path} <ExternalLink size={11} />
            </a>{" "}
            and linked from the store footer.
          </p>
        </div>
      </div>

      {serverError && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {serverError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
        >
          {isPending ? "Saving..." : page ? "Save Changes" : "Publish Page"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/admin/pages")}
          className="border border-sand rounded-full px-6 py-2.5 font-medium hover:bg-sand"
        >
          Cancel
        </button>
        {page && (
          <button
            type="button"
            onClick={handleReset}
            disabled={isPending}
            className="ml-auto text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
          >
            Reset to default text
          </button>
        )}
      </div>
    </form>
  );
}
