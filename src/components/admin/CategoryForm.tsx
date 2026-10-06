"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Category } from "@/lib/types";
import { createCategoryAction, updateCategoryAction, CategoryPatch } from "@/lib/actions/categories";
import { FieldError } from "@/components/ui/FieldError";
import CommonImageComponent from "@/components/common/CommonImageComponent";
import { useUploadImage } from "@/api_stores/mutations/useUploadImage";

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function CategoryForm({ category }: { category?: Category }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ name?: string; slug?: string }>({});
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!category);
  const [image, setImage] = useState(category?.image ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const upload = useUploadImage("categories");

  function handleNameChange(value: string) {
    setName(value);
    setErrors((e) => ({ ...e, name: undefined, ...(slugTouched ? {} : { slug: undefined }) }));
    if (!slugTouched) setSlug(slugify(value));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const found = {
      name: name.trim() ? undefined : "Name is required.",
      slug: slug.trim() ? undefined : "Slug is required.",
    };
    setErrors(found);
    if (found.name || found.slug) {
      document.getElementById(found.name ? "cf-name" : "cf-slug")?.focus();
      return;
    }
    startTransition(async () => {
      let imagePath = image.trim();
      try {
        if (imageFile) imagePath = await upload.mutateAsync({ file: imageFile, previousPath: category?.image });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Image upload failed.");
        return;
      }
      let result;
      if (category) {
        // Edit: send only what changed.
        const patch: CategoryPatch = {};
        if (name.trim() !== category.name) patch.name = name.trim();
        if (slug.trim() !== category.slug) patch.slug = slug.trim();
        if (imagePath !== category.image) patch.image = imagePath;
        result = await updateCategoryAction(category.id, patch);
      } else {
        result = await createCategoryAction({ name: name.trim(), slug: slug.trim(), image: imagePath });
      }
      if (!result.ok) {
        setError(result.error ?? "Failed to save category.");
        return;
      }
      router.push("/admin/categories");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 max-w-lg surface rounded-2xl p-5">
      <div>
        <label htmlFor="cf-name" className="block text-sm font-medium mb-1">Name *</label>
        <input
          id="cf-name"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          aria-invalid={!!errors.name}
          className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${errors.name ? "border-red-400" : "border-sand"}`}
        />
        <FieldError message={errors.name} />
      </div>
      <div>
        <label htmlFor="cf-slug" className="block text-sm font-medium mb-1">Slug *</label>
        <input
          id="cf-slug"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugTouched(true);
            setErrors((er) => ({ ...er, slug: undefined }));
          }}
          aria-invalid={!!errors.slug}
          className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${errors.slug ? "border-red-400" : "border-sand"}`}
        />
        <FieldError message={errors.slug} />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Image</label>
        <CommonImageComponent fileName={image} setImageFile={setImageFile} onRemove={() => setImage("")} />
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
          {isPending ? "Saving..." : category ? "Save Changes" : "Create Category"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/admin/categories")}
          className="border border-sand rounded-full px-6 py-2.5 font-medium hover:bg-sand"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
