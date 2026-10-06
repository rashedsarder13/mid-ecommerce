import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getHeroSlideById, listAdminHeroSlides } from "@/lib/repository";
import { HeroSlideForm } from "@/components/admin/HeroSlideForm";

export const metadata = { title: "Edit Hero Slide — Admin" };

export default async function EditHeroSlidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [slide, slides] = await Promise.all([getHeroSlideById(id), listAdminHeroSlides()]);
  if (!slide) notFound();
  const nextOrder = slides.length ? Math.max(...slides.map((s) => s.order)) + 1 : 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/hero-slides"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to hero slides
        </Link>
        <h1 className="font-display text-2xl font-semibold">Edit Hero Slide</h1>
      </div>
      <HeroSlideForm slide={slide} nextOrder={nextOrder} />
    </div>
  );
}
