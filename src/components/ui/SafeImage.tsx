"use client";

import Image, { ImageProps } from "next/image";
import { useState } from "react";
import { mediaUrl } from "@/lib/media";

const FALLBACK = "/placeholder-fallback.svg";

export function SafeImage({ src, alt, className, fill, ...rest }: ImageProps) {
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Stored media paths (from the upload API) are served by this app at `/media/<path>`.
  const resolved = typeof src === "string" ? mediaUrl(src) : src;
  const finalSrc = error || !resolved ? FALLBACK : resolved;

  // Local SVGs and inline/blob URLs cannot be (or need not be) optimised.
  const unoptimized = typeof finalSrc === "string" && (/\.svg(\?.*)?$/i.test(finalSrc) && !/^https?:/i.test(finalSrc) || /^(data|blob):/i.test(finalSrc));

  return (
    <>
      {/* Rendered before the image so the (positioned) image stacks on top of it. */}
      {!loaded && <span className="absolute inset-0 skeleton" aria-hidden="true" />}
      <Image
        {...rest}
        fill={fill}
        alt={alt}
        src={finalSrc}
        onError={() => {
          setError(true);
          setLoaded(true);
        }}
        onLoad={() => setLoaded(true)}
        className={`${fill ? "" : "relative "}${className ?? ""}`}
        unoptimized={unoptimized || undefined}
      />
    </>
  );
}
