import Link from "next/link";
import { Plus } from "lucide-react";
import { listAdminHeroSlides } from "@/lib/repository";
import { SafeImage } from "@/components/ui/SafeImage";
import { SLIDER_NOTE } from "@/lib/slider";
import { HeroSlideDeleteButton } from "@/components/admin/HeroSlideDeleteButton";

export const metadata = { title: "Hero Slides — Admin" };

export default async function AdminHeroSlidesPage() {
  const slides = await listAdminHeroSlides();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold">Hero Slides</h1>
          <p className="text-sm text-black/50 mt-1 max-w-2xl">{SLIDER_NOTE}</p>
        </div>
        <Link
          href="/admin/hero-slides/new"
          className="flex items-center gap-1.5 bg-brand text-white text-sm font-medium rounded-full px-4 py-2 hover:bg-brand-dark"
        >
          <Plus size={16} /> Add Slide
        </Link>
      </div>

      {slides.length === 0 ? (
        <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
          No hero slides yet. Use “Add Slide” to create the first one.
        </div>
      ) : (
      <div className="surface rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-2 w-12">#</th>
              <th className="py-3 px-4">Image</th>
              <th className="py-3 px-4">Link</th>
              <th className="py-3 px-4 whitespace-nowrap">Position</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            {slides
              .sort((a, b) => a.order - b.order)
              .map((s, index) => (
                <tr key={s.id} className="border-b border-sand/60">
                  <td className="py-3 pl-4 pr-2 text-black/50">{index + 1}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="relative w-24 h-12 rounded-lg overflow-hidden bg-cream">
                      <SafeImage src={s.image} alt="" fill sizes="96px" className="object-cover" />
                    </div>
                  </td>
                  <td className="py-3 px-4 text-black/60">{s.ctaLink || "—"}</td>
                  <td className="py-3 px-4 whitespace-nowrap">{s.order}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex justify-end gap-3">
                      <Link href={`/admin/hero-slides/${s.id}`} className="text-brand hover:underline text-xs font-medium">
                        Edit
                      </Link>
                      <HeroSlideDeleteButton id={s.id} heading={`slide ${s.order}`} />
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
