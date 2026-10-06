import { SafeImage } from "@/components/ui/SafeImage";

const SIZES = { lg: "h-16 w-16", md: "h-14 w-14", sm: "h-10 w-10" };

/** Square product image for tables and lists; falls back to the placeholder when there is no image. */
export function ProductThumb({ src, size = "md", alt = "" }: { src?: string | null; size?: keyof typeof SIZES; alt?: string }) {
  return (
    <div className={`relative ${SIZES[size]} shrink-0 overflow-hidden rounded-lg bg-cream`}>
      <SafeImage src={src ?? ""} alt={alt} fill sizes="64px" className="object-contain" />
    </div>
  );
}
