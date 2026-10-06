import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { listAdminPages } from "@/lib/repository";
import { getPolicyPage } from "@/lib/pages";
import { PageForm } from "@/components/admin/PageForm";

export const metadata = { title: "Edit Page — Admin" };

export default async function EditPagePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policy = getPolicyPage(slug);
  if (!policy) notFound();
  const page = (await listAdminPages()).find((p) => p.slug === slug) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/pages"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to pages
        </Link>
        <h1 className="font-display text-2xl font-semibold">Edit {policy.title}</h1>
      </div>
      <PageForm policy={policy} page={page} />
    </div>
  );
}
