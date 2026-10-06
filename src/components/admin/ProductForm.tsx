"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import { AttributeWithValues, Category, Product } from "@/lib/types";
import { createProductAction, updateProductAction } from "@/lib/actions/products";
import { computeProductPatch, isValidSku, sanitizeSkuInput, SKU_MAX_LENGTH, SKU_RULE, VariantSpec } from "@/lib/product-payload";
import {
  emptyPriceFields,
  priceFieldsFrom,
  PriceErrors,
  PriceFields,
  priceNumbers,
  validatePriceFields,
} from "@/lib/pricing";
import { PricingFields } from "@/components/admin/PricingFields";
import CommonImageComponent from "@/components/common/CommonImageComponent";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { FieldError } from "@/components/ui/FieldError";
import { useUploadImage } from "@/api_stores/mutations/useUploadImage";

// Tiptap is heavy; load it only when the form renders (client-only, it needs the DOM).
const RichTextEditor = dynamic(() => import("@/components/admin/RichTextEditor").then((m) => m.RichTextEditor), {
  ssr: false,
  loading: () => <div className="min-h-[268px] rounded-xl border border-sand skeleton" aria-busy="true" />,
});

type OptionPick = { attributeId: string; valueId: string };

type VariantRow = {
  key: number;
  sku: string;
  /** SKU as loaded (older ones can be longer than 4 characters and stay valid while unchanged). */
  originalSku: string;
  options: OptionPick[];
  image: string;
  imageFile: File | null;
  pricing: PriceFields;
  stock: string;
};

type ImageRow = { key: number; path: string; file: File | null };

type Errors = Record<string, string>;

let keySeq = 0;
const newImageRow = (path = ""): ImageRow => ({ key: keySeq++, path, file: null });
const newVariantRow = (patch: Partial<VariantRow> = {}): VariantRow => ({
  key: keySeq++,
  sku: "",
  originalSku: "",
  options: [{ attributeId: "", valueId: "" }],
  image: "",
  imageFile: null,
  pricing: emptyPriceFields(),
  stock: "",
  ...patch,
});

/** A variant's completed option picks as one comparable key; equal keys mean identical variants. */
const comboSignature = (options: OptionPick[]) =>
  options
    .filter((o) => o.attributeId && o.valueId)
    .map((o) => `${o.attributeId}:${o.valueId}`)
    .sort()
    .join("|");

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const inputClass =
  "w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
const smallInputClass =
  "w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
const smallLabel = "block text-xs font-medium text-black/60 mb-1";
const border = (error?: string) => (error ? "border-red-400" : "border-sand");

const VARIANT_FIELDS_NOTE =
  "This product has variants, so price and stock are set on each variant below. These fields are not used.";

/** Prefixes price errors so they can live in the form's flat error map (e.g. "price", "v3.price"). */
const priceErrorKeys = (prefix: string) => ({
  price: `${prefix}price`,
  sellingPrice: `${prefix}selling`,
  discount: `${prefix}discount`,
});
function pickPriceErrors(errors: Errors, prefix: string): PriceErrors {
  const keys = priceErrorKeys(prefix);
  return { price: errors[keys.price], sellingPrice: errors[keys.sellingPrice], discount: errors[keys.discount] };
}

/** SKU error for a field, or undefined. An unchanged older SKU (longer than 4) is still accepted. */
function skuError(sku: string, original: string): string | undefined {
  const value = sku.trim();
  if (!value || value === original) return undefined;
  return isValidSku(value) ? undefined : SKU_RULE;
}

function SkuInput({
  id,
  value,
  onChange,
  error,
  disabled = false,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  className: string;
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(e) => onChange(sanitizeSkuInput(e.target.value))}
      maxLength={SKU_MAX_LENGTH}
      autoCapitalize="characters"
      spellCheck={false}
      placeholder={disabled ? "Set per variant" : "Auto if empty"}
      disabled={disabled}
      aria-invalid={!!error}
      className={`${className} ${border(error)} font-mono uppercase disabled:bg-cream disabled:text-black/40 disabled:cursor-not-allowed`}
    />
  );
}

export function ProductForm({
  categories,
  attributes,
  product,
  backHref = "/admin/products",
}: {
  categories: Category[];
  attributes: AttributeWithValues[];
  product?: Product;
  backHref?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [pricing, setPricing] = useState<PriceFields>(() =>
    product ? priceFieldsFrom(product.compareAtPrice, product.price) : emptyPriceFields()
  );
  const [stock, setStock] = useState(product && product.variants.length === 0 ? String(product.stock) : "");
  const originalSku = product && product.variants.length === 0 ? product.defaultVariantSku ?? "" : "";
  const [sku, setSku] = useState(originalSku);
  const [description, setDescription] = useState(product?.description ?? "");
  const upload = useUploadImage("products");
  // Only picked images are rows; an empty upload slot is always shown after them.
  const [images, setImages] = useState<ImageRow[]>(() => (product?.images ?? []).map((p) => newImageRow(p)));
  const [uploadSlotKey, setUploadSlotKey] = useState(() => keySeq++);
  const [variants, setVariants] = useState<VariantRow[]>(() =>
    (product?.variants ?? []).map((v) =>
      newVariantRow({
        sku: v.sku,
        originalSku: v.sku,
        options: v.attributes.length
          ? v.attributes.map((a) => ({ attributeId: a.attributeId ?? "", valueId: a.valueId ?? "" }))
          : [{ attributeId: "", valueId: "" }],
        image: v.image ?? "",
        // A variant without a discount has no regular price of its own; never borrow the product's (cheapest variant's) one.
        pricing: priceFieldsFrom(v.compareAtPrice, v.price ?? product?.price),
        stock: String(v.stock),
      })
    )
  );
  const [notice, setNotice] = useState<string | null>(null);

  const hasVariants = variants.length > 0;

  function clearError(...keys: string[]) {
    setErrors((prev) => {
      if (!keys.some((k) => k in prev)) return prev;
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
  }

  function handleNameChange(value: string) {
    setName(value);
    clearError("name", "slug");
    // Typing the name always regenerates the slug; it can still be adjusted by hand afterwards.
    setSlug(slugify(value));
  }

  function addImage(file: File) {
    // The slot that picked the file becomes this image (same key, so its preview is kept) and a fresh slot follows.
    setImages((imgs) => [...imgs, { key: uploadSlotKey, path: "", file }]);
    setUploadSlotKey(keySeq++);
  }
  function removeImage(key: number) {
    setImages((imgs) => imgs.filter((r) => r.key !== key));
  }

  function addVariant() {
    // New variants start with the last variant's prices (or the product prices for the first one).
    const source = variants.at(-1)?.pricing ?? pricing;
    setVariants((vs) => [...vs, newVariantRow({ pricing: { ...source } })]);
    clearError(...Object.values(priceErrorKeys("")));
  }
  function patchVariant(key: number, patch: Partial<VariantRow>) {
    setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  }
  function patchOption(key: number, index: number, patch: Partial<OptionPick>) {
    setVariants((vs) =>
      vs.map((v) => (v.key === key ? { ...v, options: v.options.map((o, i) => (i === index ? { ...o, ...patch } : o)) } : v))
    );
  }

  const attributeChoices = (v: VariantRow, index: number) =>
    attributes
      .filter((a) => a.id === v.options[index].attributeId || !v.options.some((o) => o.attributeId === a.id))
      .map((a) => ({ value: a.id, label: a.name }));

  /** Values for one option row, without those that would make this variant identical to another variant. */
  function valueChoices(v: VariantRow, index: number) {
    const current = v.options[index];
    const attribute = attributes.find((a) => a.id === current.attributeId);
    if (!attribute) return [];
    const taken = new Set(variants.filter((w) => w.key !== v.key).map((w) => comboSignature(w.options)));
    return attribute.values
      .filter((x) => {
        if (x.id === current.valueId) return true;
        const withValue = v.options.map((o, i) => (i === index ? { ...o, valueId: x.id } : o));
        return !taken.has(comboSignature(withValue));
      })
      .map((x) => ({ value: x.id, label: x.value }));
  }

  function variantLabel(v: VariantRow) {
    return v.options
      .map((o) => attributes.find((a) => a.id === o.attributeId)?.values.find((x) => x.id === o.valueId)?.value)
      .filter(Boolean)
      .join(" / ");
  }

  function addPriceErrors(found: Errors, fields: PriceFields, prefix: string) {
    const keys = priceErrorKeys(prefix);
    const problems = validatePriceFields(fields);
    (Object.keys(problems) as (keyof PriceErrors)[]).forEach((k) => {
      if (problems[k]) found[keys[k]] = problems[k]!;
    });
  }

  /** Field-by-field validation: each missing or invalid field gets its own message. */
  function validate(): Errors {
    const found: Errors = {};
    if (!name.trim()) found.name = "Product name is required.";
    if (!slug.trim()) found.slug = "Slug is required.";
    if (!categoryId) found.category = "Category is required.";
    // With variants, the product-level prices are disabled and each variant carries its own.
    if (!hasVariants) {
      addPriceErrors(found, pricing, "");
      const problem = skuError(sku, originalSku);
      if (problem) found.sku = problem;
    }

    const seen = new Map<string, number>(); // combination -> variant number that has it
    const skuOwner = new Map<string, number>(); // SKU -> variant number that has it
    variants.forEach((v, n) => {
      const variantSku = v.sku.trim().toUpperCase();
      const skuProblem = skuError(v.sku, v.originalSku);
      if (skuProblem) found[`v${v.key}.sku`] = skuProblem;
      else if (variantSku) {
        const owner = skuOwner.get(variantSku);
        if (owner !== undefined) found[`v${v.key}.sku`] = `Same SKU as Variant ${owner}.`;
        else skuOwner.set(variantSku, n + 1);
      }
      v.options.forEach((o, i) => {
        if (!o.attributeId) found[`v${v.key}.attr.${i}`] = "Option is required.";
        else if (!o.valueId) found[`v${v.key}.value.${i}`] = "Value is required.";
      });
      // The pickers hide taken combinations, but removing an option row can still leave two variants equal.
      if (v.options.every((o) => o.attributeId && o.valueId)) {
        const signature = comboSignature(v.options);
        const first = seen.get(signature);
        if (first !== undefined) found[`v${v.key}.duplicate`] = `Same options as Variant ${first}. Each variant needs a different combination.`;
        else seen.set(signature, n + 1);
      }
      const variantStock = Number(v.stock);
      if (v.stock.trim() === "") found[`v${v.key}.stock`] = "Stock is required.";
      else if (!Number.isInteger(variantStock) || variantStock < 0) found[`v${v.key}.stock`] = "Stock must be a whole number, 0 or more.";
      addPriceErrors(found, v.pricing, `v${v.key}.`);
    });
    return found;
  }

  function focusFirstError(found: Errors) {
    const order: [string, string][] = [
      ["name", "pf-name"],
      ["slug", "pf-slug"],
      ["category", "pf-category"],
      ["sku", "pf-sku"],
      ["price", "pf-price"],
      ["selling", "pf-selling"],
      ["discount", "pf-discount"],
    ];
    const hit = order.find(([k]) => found[k]);
    if (hit) {
      const el = document.getElementById(hit[1]);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      (el as HTMLElement | null)?.focus({ preventScroll: true });
      return;
    }
    document.querySelector('[data-variant-error="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    setNotice(null);

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }

    startTransition(async () => {
      // Pick-then-upload: new files are uploaded when the form is saved.
      let imagePaths: string[];
      let variantImages: (string | undefined)[];
      try {
        imagePaths = (
          await Promise.all(images.map(async (r) => (r.file ? upload.mutateAsync(r.file) : r.path.trim())))
        ).filter(Boolean);
        variantImages = await Promise.all(
          variants.map(async (v) => (v.imageFile ? upload.mutateAsync(v.imageFile) : v.image.trim() || undefined))
        );
      } catch (err) {
        setServerError(err instanceof Error ? err.message : "Image upload failed.");
        return;
      }

      const productPrices = priceNumbers(pricing);
      // Empty SKUs get a free 4-digit code on the server.
      const optionVariants: VariantSpec[] = variants.map((v, i) => {
        const prices = priceNumbers(v.pricing);
        return {
          sku: v.sku.trim(),
          price: prices.sellingPrice,
          compareAtPrice: prices.price,
          stock: Number(v.stock) || 0,
          image: variantImages[i],
          options: v.options.map((o) => ({ attributeId: o.attributeId, attributeValueId: o.valueId })),
        };
      });
      const values = {
        name: name.trim(),
        slug: slug.trim(),
        categoryId,
        description:
          /<(img|hr|table)\b/i.test(description) || description.replace(/<[^>]*>/g, "").trim() ? description.trim() : "",
        images: imagePaths,
        hasOptions: hasVariants,
        price: productPrices.sellingPrice,
        compareAtPrice: productPrices.price,
        stock: Number(stock) || 0,
        sku: sku.trim(),
      };

      let result;
      if (product) {
        // Edit: send only what changed.
        const patch = computeProductPatch(product, { ...values, variants: optionVariants });
        if (Object.keys(patch).length === 0) {
          setNotice("No changes to save - nothing was edited.");
          return;
        }
        result = await updateProductAction(product.id, patch);
      } else {
        result = await createProductAction({
          ...values,
          variants: hasVariants
            ? optionVariants
            : [
                {
                  sku: values.sku,
                  price: values.price,
                  compareAtPrice: values.compareAtPrice,
                  stock: values.stock,
                  options: [],
                },
              ],
        });
      }

      if (!result.ok) {
        setServerError(result.error ?? "Failed to save product.");
        return;
      }
      router.push(backHref);
      router.refresh();
    });
  }

  // Picked images, then one empty slot; a single keyed list so the slot that picked a file keeps its preview.
  const imageSlots = [
    ...images.map((row, idx) => (
      <CommonImageComponent
        key={row.key}
        label={idx === 0 ? "Main image" : `Image ${idx + 1}`}
        fileName={row.path}
        setImageFile={() => {}}
        onRemove={() => removeImage(row.key)}
      />
    )),
    <CommonImageComponent
      key={uploadSlotKey}
      label={images.length === 0 ? "Main image" : "Add image"}
      setImageFile={(f) => f && addImage(f)}
    />,
  ];

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-3xl" noValidate>
      <div className="surface rounded-2xl p-5 flex flex-col gap-4">
        <h2 className="font-display font-semibold text-lg">Basic Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pf-name" className="block text-sm font-medium mb-1">
              Product Name *
            </label>
            <input
              id="pf-name"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Merino Wool Yarn 100g"
              aria-invalid={!!errors.name}
              className={`${inputClass} ${border(errors.name)}`}
            />
            <FieldError message={errors.name} />
          </div>
          <div>
            <label htmlFor="pf-slug" className="block text-sm font-medium mb-1">
              Slug *
            </label>
            <input
              id="pf-slug"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                clearError("slug");
              }}
              placeholder="e.g. merino-wool-yarn-100g"
              aria-invalid={!!errors.slug}
              className={`${inputClass} ${border(errors.slug)}`}
            />
            {errors.slug ? (
              <FieldError message={errors.slug} />
            ) : (
              <p className="text-xs text-black/50 mt-1">Used in the product link. Filled in from the name.</p>
            )}
          </div>
          <div>
            <label htmlFor="pf-category" className="block text-sm font-medium mb-1">
              Category *
            </label>
            <SearchableSelect
              id="pf-category"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={categoryId}
              onChange={(v) => {
                setCategoryId(v);
                clearError("category");
              }}
              placeholder="Choose a category"
              searchPlaceholder="Search categories"
              emptyText="No categories - add one first"
              invalid={!!errors.category}
            />
            <FieldError message={errors.category} />
          </div>
          <div>
            <label htmlFor="pf-stock" className="block text-sm font-medium mb-1">
              Stock
            </label>
            {/* A disabled input swallows hover events, so the tooltip lives on the wrapper. */}
            <div title={hasVariants ? VARIANT_FIELDS_NOTE : undefined} className={hasVariants ? "cursor-not-allowed" : ""}>
              <input
                id="pf-stock"
                type="number"
                min="0"
                inputMode="numeric"
                placeholder={hasVariants ? "Set per variant" : "e.g. 25"}
                value={hasVariants ? "" : stock}
                onChange={(e) => setStock(e.target.value)}
                disabled={hasVariants}
                className={`${inputClass} border-sand disabled:bg-cream disabled:text-black/40 disabled:cursor-not-allowed`}
              />
            </div>
            {!hasVariants && <p className="text-xs text-black/50 mt-1">Units available. 0 if left empty.</p>}
          </div>
          <div>
            <label htmlFor="pf-sku" className="block text-sm font-medium mb-1">
              SKU
            </label>
            <div title={hasVariants ? "This product has variants, so each variant has its own SKU below." : undefined}>
              <SkuInput
                id="pf-sku"
                value={hasVariants ? "" : sku}
                onChange={(value) => {
                  setSku(value);
                  clearError("sku");
                }}
                error={errors.sku}
                disabled={hasVariants}
                className={inputClass}
              />
            </div>
            <FieldError message={errors.sku} />
            {!hasVariants && !errors.sku && (
              <p className="text-xs text-black/50 mt-1">Up to 4 letters or numbers. Left empty, a unique 4-digit code is generated.</p>
            )}
          </div>
        </div>

        <div title={hasVariants ? VARIANT_FIELDS_NOTE : undefined} className={hasVariants ? "cursor-not-allowed" : ""}>
          <PricingFields
            idPrefix="pf"
            value={pricing}
            onChange={(next) => {
              setPricing(next);
              clearError(...Object.values(priceErrorKeys("")));
            }}
            errors={pickPriceErrors(errors, "")}
            disabled={hasVariants}
          />
        </div>
        <p className="text-xs text-black/50 -mt-2" id="pf-pricing-note">
          {hasVariants
            ? VARIANT_FIELDS_NOTE
            : "Customers pay the selling price. To show a discount, also enter the regular price (the same or higher); the discount is calculated from the two, or enter the discount and the selling price follows."}
        </p>

        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <RichTextEditor
            value={description}
            onChange={setDescription}
            placeholder="Describe the product: material, weight, length, care instructions..."
          />
        </div>
      </div>

      <div className="surface rounded-2xl p-5 flex flex-col gap-3">
        <div>
          <h2 className="font-display font-semibold text-lg">Images</h2>
          <p className="text-xs text-black/50 mt-0.5">
            The first image is the main image. After you pick one, a new slot appears beside it for the next.
          </p>
        </div>
        <div className="flex flex-wrap gap-4">{imageSlots}</div>
      </div>

      <div className="surface rounded-2xl p-5 flex flex-col gap-3">
        <h2 className="font-display font-semibold text-lg">Variants</h2>
        <p className="text-xs text-black/50">
          Leave empty if this product has no selectable options (a single &quot;Add to Cart&quot; button will show).
          Options and values come from the{" "}
          <Link href="/admin/variants" className="text-brand underline" target="_blank">
            Variants
          </Link>{" "}
          module. Each variant has its own price and stock.
        </p>
        {hasVariants && attributes.length === 0 && (
          <p className="text-sm text-red-600">
            No variant options exist yet. Create them under{" "}
            <Link href="/admin/variants" className="underline" target="_blank">
              Variants
            </Link>{" "}
            first, then reload this page.
          </p>
        )}

        {variants.map((v, variantIndex) => {
          const hasError = Object.keys(errors).some((k) => k.startsWith(`v${v.key}.`));
          const title = variantLabel(v);
          const idBase = `pf-v${v.key}`;
          return (
            <div
              key={v.key}
              data-variant-error={hasError ? "true" : undefined}
              className={`border rounded-xl p-4 flex flex-col gap-4 ${hasError ? "border-red-300" : "border-sand"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  Variant {variantIndex + 1}
                  {title && <span className="font-normal text-black/50"> - {title}</span>}
                </h3>
                <button
                  type="button"
                  onClick={() => setVariants((vs) => vs.filter((x) => x.key !== v.key))}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                  aria-label={`Remove variant ${variantIndex + 1}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {v.options.map((opt, index) => {
                  const allValues = attributes.find((a) => a.id === opt.attributeId)?.values ?? [];
                  const choices = valueChoices(v, index);
                  const attrError = errors[`v${v.key}.attr.${index}`];
                  const valueError = errors[`v${v.key}.value.${index}`];
                  return (
                    <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-start">
                      <div>
                        <label htmlFor={`${idBase}-attr-${index}`} className={smallLabel}>
                          Option *
                        </label>
                        <SearchableSelect
                          id={`${idBase}-attr-${index}`}
                          options={attributeChoices(v, index)}
                          value={opt.attributeId}
                          onChange={(attributeId) => {
                            patchOption(v.key, index, { attributeId, valueId: "" });
                            clearError(`v${v.key}.attr.${index}`, `v${v.key}.value.${index}`, `v${v.key}.duplicate`);
                          }}
                          placeholder="Choose option (e.g. Colour)"
                          searchPlaceholder="Search options"
                          emptyText="No options - add them under Variants"
                          invalid={!!attrError}
                        />
                        <FieldError message={attrError} />
                      </div>
                      <div>
                        <label htmlFor={`${idBase}-value-${index}`} className={smallLabel}>
                          Value *
                        </label>
                        <SearchableSelect
                          id={`${idBase}-value-${index}`}
                          options={choices}
                          value={opt.valueId}
                          onChange={(valueId) => {
                            patchOption(v.key, index, { valueId });
                            clearError(`v${v.key}.value.${index}`, `v${v.key}.duplicate`);
                          }}
                          placeholder={opt.attributeId ? "Choose value (e.g. Red)" : "Pick an option first"}
                          searchPlaceholder="Search values"
                          emptyText={
                            allValues.length > 0
                              ? "All values are used by other variants"
                              : "No values - add them under Variants"
                          }
                          disabled={!opt.attributeId}
                          invalid={!!valueError}
                        />
                        <FieldError message={valueError} />
                      </div>
                      {v.options.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            patchVariant(v.key, { options: v.options.filter((_, i) => i !== index) });
                            clearError(`v${v.key}.duplicate`);
                          }}
                          className="p-1.5 mt-7 text-black/40 hover:text-red-600"
                          aria-label="Remove option"
                        >
                          <X size={14} />
                        </button>
                      ) : (
                        <span className="w-7" />
                      )}
                    </div>
                  );
                })}
                {v.options.length < attributes.length && (
                  <button
                    type="button"
                    onClick={() => patchVariant(v.key, { options: [...v.options, { attributeId: "", valueId: "" }] })}
                    className="self-start text-xs font-medium text-brand flex items-center gap-1"
                  >
                    <Plus size={12} /> Add another option (e.g. Size)
                  </button>
                )}
                <FieldError message={errors[`v${v.key}.duplicate`]} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor={`${idBase}-sku`} className={smallLabel}>
                    SKU
                  </label>
                  <SkuInput
                    id={`${idBase}-sku`}
                    value={v.sku}
                    onChange={(value) => {
                      patchVariant(v.key, { sku: value });
                      clearError(`v${v.key}.sku`);
                    }}
                    error={errors[`v${v.key}.sku`]}
                    className={smallInputClass}
                  />
                  <FieldError message={errors[`v${v.key}.sku`]} />
                </div>
                <div>
                  <label htmlFor={`${idBase}-stock`} className={smallLabel}>
                    Stock *
                  </label>
                  <input
                    id={`${idBase}-stock`}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={v.stock}
                    onChange={(e) => {
                      patchVariant(v.key, { stock: e.target.value });
                      clearError(`v${v.key}.stock`);
                    }}
                    placeholder="e.g. 10"
                    aria-invalid={!!errors[`v${v.key}.stock`]}
                    className={`${smallInputClass} ${border(errors[`v${v.key}.stock`])}`}
                  />
                  <FieldError message={errors[`v${v.key}.stock`]} />
                </div>
              </div>

              <PricingFields
                idPrefix={idBase}
                compact
                value={v.pricing}
                onChange={(next) => {
                  patchVariant(v.key, { pricing: next });
                  clearError(...Object.values(priceErrorKeys(`v${v.key}.`)));
                }}
                errors={pickPriceErrors(errors, `v${v.key}.`)}
              />

              <CommonImageComponent
                label="Variant image (optional)"
                fileName={v.image}
                setImageFile={(f) => patchVariant(v.key, { imageFile: f })}
                onRemove={() => patchVariant(v.key, { image: "", imageFile: null })}
                className="size-24"
              />
            </div>
          );
        })}

        {/* Below the last variant, so the next one can be added without scrolling back up. */}
        <button
          type="button"
          onClick={addVariant}
          className="self-start flex items-center gap-1.5 rounded-full border border-dashed border-brand/50 px-4 py-2 text-sm font-medium text-brand hover:bg-brand/5"
        >
          <Plus size={14} /> {hasVariants ? "Add Another Variant" : "Add Variant"}
        </button>
      </div>

      {notice && (
        <p className="text-sm font-medium text-black/60" role="status">
          {notice}
        </p>
      )}

      {serverError && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {serverError}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
        >
          {isPending ? "Saving..." : product ? "Save Changes" : "Create Product"}
        </button>
        <button
          type="button"
          onClick={() => router.push(backHref)}
          disabled={isPending}
          className="border border-sand rounded-full px-6 py-2.5 font-medium hover:bg-sand disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
