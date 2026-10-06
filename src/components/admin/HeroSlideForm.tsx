"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HeroSlide } from "@/lib/types";
import { saveHeroSlideAction } from "@/lib/actions/hero-slides";
import CommonImageComponent from "@/components/common/CommonImageComponent";
import { SLIDER_NOTE } from "@/lib/slider";
import { useUploadImage } from "@/api_stores/mutations/useUploadImage";

export function HeroSlideForm({ slide, nextOrder }: { slide?: HeroSlide; nextOrder: number }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [image, setImage] = useState(slide?.image ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const upload = useUploadImage("slides");
  const [link, setLink] = useState(slide?.ctaLink ?? "");
  const [order, setOrder] = useState(String(slide?.order ?? nextOrder));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!image.trim() && !imageFile) {
      setImageError("Image is required.");
      return;
    }
    setImageError(null);
    startTransition(async () => {
      let imagePath = image.trim();
      try {
        if (imageFile) imagePath = await upload.mutateAsync({ file: imageFile, previousPath: slide?.image });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Image upload failed.");
        return;
      }
      const result = await saveHeroSlideAction({
        id: slide?.id,
        image: imagePath,
        link: link.trim(),
        order: Number(order) || nextOrder,
      });
      if (!result.ok) {
        setError(result.error ?? "Failed to save slide.");
        return;
      }
      router.push("/admin/hero-slides");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 max-w-lg surface rounded-2xl p-5">
      <div>
        <label className="block text-sm font-medium mb-1">Image *</label>
        <CommonImageComponent
          fileName={image}
          setImageFile={(f) => {
            setImageFile(f);
            if (f) setImageError(null);
          }}
          onRemove={() => setImage("")}
          error={imageError}
          hint={SLIDER_NOTE}
          className="h-48 w-72"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Link (optional)</label>
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="/products or https://..."
          className="w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <p className="text-xs text-black/50 mt-1">Where the slide goes when clicked. Slides carry an image and a link only.</p>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Position</label>
        <input
          type="number"
          min="1"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          className="w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
        />
      </div>
      {error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
        >
          {isPending ? "Saving..." : slide ? "Save Changes" : "Create Slide"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/admin/hero-slides")}
          className="border border-sand rounded-full px-6 py-2.5 font-medium hover:bg-sand"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
