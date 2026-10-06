"use client";

import { useRef, useState } from "react";
import { SafeImage } from "@/components/ui/SafeImage";

const ZOOM = 2.5;
const LENS_SIZE = 200; // px

export function ProductGallery({
  images,
  activeImage,
  onSelect,
  alt,
  overlay,
}: {
  images: string[];
  activeImage: string;
  onSelect: (image: string) => void;
  alt: string;
  overlay?: React.ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const [zooming, setZooming] = useState(false);

  // Magnifier lens for mouse users: a round loupe follows the cursor and shows the image at ZOOM×.
  function moveLens(e: React.PointerEvent<HTMLDivElement>) {
    const frame = frameRef.current;
    const lens = lensRef.current;
    const img = frame?.querySelector<HTMLImageElement>("img[data-zoom-source]");
    if (e.pointerType !== "mouse" || !frame || !lens || !img?.naturalWidth || (e.target as HTMLElement).closest("button")) {
      setZooming(false);
      return;
    }
    const rect = frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Where the picture is drawn inside the frame (object-cover, anchored top-centre).
    const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const drawnWidth = img.naturalWidth * scale;
    const drawnHeight = img.naturalHeight * scale;
    const offsetX = (rect.width - drawnWidth) / 2;

    lens.style.translate = `${x - LENS_SIZE / 2}px ${y - LENS_SIZE / 2}px`;
    lens.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
    lens.style.backgroundSize = `${drawnWidth * ZOOM}px ${drawnHeight * ZOOM}px`;
    lens.style.backgroundPosition = `${LENS_SIZE / 2 - (x - offsetX) * ZOOM}px ${LENS_SIZE / 2 - y * ZOOM}px`;
    setZooming(true);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={frameRef}
        onPointerMove={moveLens}
        onPointerLeave={() => setZooming(false)}
        className={`relative aspect-[3/4] bg-cream rounded-2xl overflow-hidden surface ${zooming ? "cursor-crosshair" : ""}`}
      >
        <SafeImage
          src={activeImage}
          alt={alt}
          fill
          loading="eager"
          fetchPriority="high"
          quality={85}
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover object-top"
          data-zoom-source
        />
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{ width: LENS_SIZE, height: LENS_SIZE }}
          className={`pointer-events-none absolute left-0 top-0 z-10 rounded-full bg-cream bg-no-repeat shadow-[0_8px_30px_rgba(0,0,0,0.25)] ring-1 ring-black/10 transition-opacity duration-150 ${
            zooming ? "opacity-100" : "opacity-0"
          }`}
        />
        {overlay}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          {images.map((img, i) => (
            <button
              key={img + i}
              onClick={() => onSelect(img)}
              aria-label={`View image ${i + 1}`}
              aria-current={img === activeImage}
              className={`relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all ${
                img === activeImage ? "border-brand scale-95" : "border-sand hover:border-brand/50"
              }`}
            >
              <SafeImage src={img} alt="" fill sizes="80px" className="object-cover object-top" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
