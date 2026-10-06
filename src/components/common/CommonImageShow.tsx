"use client";

import { useCallback, useState } from "react";
import { mediaUrl } from "@/lib/media";

type Props = {
  /** Stored media path from the upload API (or a direct URL). */
  fileName?: string | undefined | null;
  className?: string;
  height?: number;
  width?: number;
  type?: "avatar";
  isLoading?: boolean;
  src?: string;
};

const cn = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" ");
const FALLBACK = "/placeholder-fallback.svg";

const CommonImageShow = ({ fileName, className, height = 500, width = 500, type, isLoading = false, src }: Props) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const resolved = src || mediaUrl(fileName);
  const imageUrl = failed || !resolved ? FALLBACK : resolved;
  const loading = isLoading || (!loaded && !!resolved && !failed);

  // An image that finishes loading before hydration never fires React's onLoad (or onError), so check it on mount.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (!el?.complete) return;
    if (el.naturalWidth > 0) setLoaded(true);
    else setFailed(true);
  }, []);

  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={imageUrl}
      alt="Image"
      width={width}
      height={height}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={cn(
        type === "avatar" ? "size-full object-cover" : "h-full w-full bg-cream object-contain",
        "transition-opacity duration-300",
        loading ? "opacity-0" : "opacity-100"
      )}
    />
  );

  return (
    <div className={cn("relative overflow-hidden", type === "avatar" && "size-10 rounded-full", className)}>
      {loading && <span className="absolute inset-0 skeleton" aria-hidden="true" />}
      {img}
    </div>
  );
};

export default CommonImageShow;
