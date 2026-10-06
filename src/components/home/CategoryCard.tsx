import Link from "next/link";
import { Category } from "@/lib/types";
import { SafeImage } from "@/components/ui/SafeImage";

export function CategoryCard({ category }: { category: Category }) {
  return (
    <Link
      href={`/categories/${category.slug}`}
      className="group relative aspect-[4/3] rounded-2xl overflow-hidden surface surface-interactive"
    >
      <SafeImage
        src={category.image}
        alt={category.name}
        fill
        sizes="(max-width: 640px) 50vw, 25vw"
        className="object-cover group-hover:scale-110 transition-transform duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/10 to-transparent group-hover:from-brand-dark/70 transition-colors duration-300" />
      <div className="absolute inset-x-0 bottom-0 p-3">
        <span className="font-display font-semibold text-white text-sm sm:text-base">{category.name}</span>
      </div>
    </Link>
  );
}
