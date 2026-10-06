"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HeroSlide } from "@/lib/types";
import { SafeImage } from "@/components/ui/SafeImage";

export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const goTo = useCallback((i: number) => setIndex((i + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;
    timer.current = setInterval(() => setIndex((i) => (i + 1) % slides.length), 6000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [slides.length]);

  if (slides.length === 0) return null;

  return (
    // Slides share one grid cell: the slider spans the section width and takes the tallest image's height,
    // so any upload size is shown whole instead of being cropped to a fixed ratio.
    <div className="relative grid w-full overflow-hidden rounded-2xl bg-brand">
      {slides.map((slide, i) => (
        <div
          key={slide.id}
          className={`relative col-start-1 row-start-1 self-center transition-opacity duration-700 ${i === index ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          aria-hidden={i !== index}
        >
          <SafeImage
            src={slide.image}
            alt={slide.heading || "Promotion"}
            width={0}
            height={0}
            sizes="(max-width: 1280px) 100vw, 1280px"
            loading={i === 0 ? "eager" : "lazy"}
            fetchPriority={i === 0 ? "high" : undefined}
            className="block w-full h-auto"
          />
          {slide.heading && <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />}
          {slide.heading && (
            <div className="absolute inset-0 flex flex-col justify-end sm:justify-center px-6 sm:px-12 pb-8 sm:pb-0 max-w-xl">
              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-semibold text-white mb-2 animate-fade-up">
                {slide.heading}
              </h1>
              {slide.subtext && (
                <p className="text-white/90 text-sm sm:text-base mb-4 animate-fade-up" style={{ animationDelay: "0.1s" }}>
                  {slide.subtext}
                </p>
              )}
              {slide.ctaLink && slide.ctaLabel && (
                <Link
                  href={slide.ctaLink}
                  className="inline-flex w-fit items-center bg-gold text-brand-dark font-semibold px-5 py-2.5 rounded-full hover:brightness-95 transition-all animate-fade-up"
                  style={{ animationDelay: "0.2s" }}
                >
                  {slide.ctaLabel}
                </Link>
              )}
            </div>
          )}
          {/* Image-only slides (all the backend stores) link straight to their URL. */}
          {!slide.heading && slide.ctaLink && (
            slide.ctaLink.startsWith("/") ? (
              <Link href={slide.ctaLink} className="absolute inset-0" aria-label="View promotion" tabIndex={i === index ? 0 : -1} />
            ) : (
              <a href={slide.ctaLink} className="absolute inset-0" aria-label="View promotion" tabIndex={i === index ? 0 : -1} />
            )
          )}
        </div>
      ))}

      {slides.length > 1 && (
        <>
          <button
            onClick={() => goTo(index - 1)}
            aria-label="Previous slide"
            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-2 shadow"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            onClick={() => goTo(index + 1)}
            aria-label="Next slide"
            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-2 shadow"
          >
            <ChevronRight size={20} />
          </button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
            {slides.map((s, i) => (
              <button
                key={s.id}
                onClick={() => goTo(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
