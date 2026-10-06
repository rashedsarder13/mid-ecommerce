import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Product } from "@/lib/types";
import { getProductBySlug, listSimilarProducts, isProductAvailable } from "@/lib/repository";
import { ProductDetailClient } from "@/components/product/ProductDetailClient";
import { SimilarProducts } from "@/components/product/SimilarProducts";
import { ScrollToTop } from "@/components/ui/ScrollToTop";
import { mediaUrl } from "@/lib/media";
import { BRAND } from "@/lib/brand";
import { SITE_NAME, plainText, siteOrigin } from "@/lib/seo";

const DEFAULT_DESCRIPTION = BRAND.description;

/** Structured data wants absolute image URLs (uploaded media is served from `/media/...`). */
function absoluteUrl(url: string): string {
  return url.startsWith("/") && !url.startsWith("//") ? `${siteOrigin()}${url}` : url;
}

/** Streams in after the main product so the extra backend round trip doesn't block the page. */
async function SimilarProductsSection({ product }: { product: Product }) {
  const similar = await listSimilarProducts(product);
  return <SimilarProducts products={similar} />;
}

function SimilarProductsSkeleton() {
  return (
    <section className="mt-14" aria-hidden="true">
      <div className="h-7 w-48 rounded-lg skeleton mb-4" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={`aspect-[3/4] rounded-2xl skeleton ${i === 3 ? "hidden lg:block" : ""} ${i === 2 ? "hidden sm:block" : ""}`} />
        ))}
      </div>
    </section>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Product not found", robots: { index: false } };

  const canonical = `/products/${slug}`;
  const description = plainText(product.description) || DEFAULT_DESCRIPTION;
  return {
    title: product.name,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title: product.name,
      description,
      url: canonical,
      images: product.images[0] ? [{ url: mediaUrl(product.images[0]) }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const prices = [product.price, ...product.variants.map((v) => v.price ?? product.price)];
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);
  const availability = isProductAvailable(product) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const url = `${siteOrigin()}/products/${slug}`;
  const sku = product.defaultVariantSku || product.variants[0]?.sku;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.images.slice(0, 5).map((image) => absoluteUrl(mediaUrl(image))),
    description: plainText(product.description, 500) || undefined,
    sku: sku || undefined,
    brand: { "@type": "Brand", name: SITE_NAME },
    offers:
      lowPrice !== highPrice
        ? {
            "@type": "AggregateOffer",
            url,
            priceCurrency: "BDT",
            lowPrice,
            highPrice,
            offerCount: product.variants.length,
            availability,
            itemCondition: "https://schema.org/NewCondition",
          }
        : {
            "@type": "Offer",
            url,
            priceCurrency: "BDT",
            price: product.price,
            availability,
            itemCondition: "https://schema.org/NewCondition",
          },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 lg:pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ScrollToTop />
      <ProductDetailClient product={product} />
      <Suspense fallback={<SimilarProductsSkeleton />}>
        <SimilarProductsSection product={product} />
      </Suspense>
    </div>
  );
}
