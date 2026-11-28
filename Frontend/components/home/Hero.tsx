"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { HomepageConfig } from "@/lib/db/store";

interface HeroImage {
  url: string;
  alt?: string;
}

// Default copy used ONLY when the admin has not managed hero content yet
// (pre-migration databases / a never-saved config). Once the hero-carousel
// schema is migrated and the admin saves, these fields come from the DB.
const DEFAULT_LINE2 = "Praeludium Chronograph";
const DEFAULT_LINE1 = "The";
const DEFAULT_EYEBROW = "Praeludium Collection";
const DEFAULT_DESCRIPTION =
  "The watch combines the typical sleek design of the Praeludium collection with the sportiness, robustness and functionality of a chronograph.";

const COVERFLOW_TRANSITION_MS = 700;

export default function Hero({ initialConfig }: { initialConfig?: Partial<HomepageConfig> }) {
  const cfg = initialConfig || {};

  // ── Images: admin-managed carousel first; the legacy hero image stays the
  //    single-image fallback so pre-migration content keeps rendering. ──
  const adminImages: HeroImage[] = Array.isArray(cfg.heroImages)
    ? cfg.heroImages.filter((i) => i && typeof i.url === "string" && i.url.trim() !== "")
    : [];
  const images: HeroImage[] =
    adminImages.length > 0
      ? adminImages
      : cfg.heroImage
        ? [{ url: cfg.heroImage, alt: cfg.heroHeadlineLine2?.trim() || DEFAULT_LINE2 }]
        : [{ url: "/Main.png", alt: DEFAULT_LINE2 }];

  const canCarousel = cfg.heroShowCarousel !== false && images.length > 1;
  const showButtons = cfg.heroShowButtons !== false;

  const [current, setCurrent] = useState(() => {
    const d = Number.isInteger(cfg.heroDefaultImage) ? (cfg.heroDefaultImage as number) : 0;
    return Math.min(Math.max(d, 0), Math.max(0, images.length - 1));
  });

  // Clamp when the image list shrinks (config revalidation) — never point at
  // a removed slot.
  useEffect(() => {
    setCurrent((c) => Math.min(c, Math.max(0, images.length - 1)));
  }, [images.length]);

  const handlePrev = () => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    window.setTimeout(() => {
      isTransitioningRef.current = false;
    }, COVERFLOW_TRANSITION_MS);
    setCurrent((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    window.setTimeout(() => {
      isTransitioningRef.current = false;
    }, COVERFLOW_TRANSITION_MS);
    setCurrent((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  // Transition tracking to prevent double-triggering
  const isTransitioningRef = useRef(false);

  // Mobile touch swipe (threshold keeps it from hijacking vertical scroll).
  const touchStartX = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (!canCarousel) return;
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !canCarousel) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 40) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  // ── Content: admin fields first, legacy fields as fallback, then the
  //    built-in minimal defaults. ──
  const eyebrow =
    cfg.heroCollectionLabel?.trim() || cfg.heroSubtitle?.trim() || DEFAULT_EYEBROW;
  const line2 = cfg.heroHeadlineLine2?.trim() || DEFAULT_LINE2;
  const line1 = cfg.heroHeadlineLine1?.trim() || DEFAULT_LINE1;
  const description = cfg.heroDescription?.trim() || DEFAULT_DESCRIPTION;
  const primaryText = cfg.heroPrimaryBtnText?.trim() || "See Collection";
  const primaryLink = cfg.heroPrimaryBtnLink?.trim() || "/products";
  const secondaryText = cfg.heroSecondaryBtnText?.trim() || "Explore";
  const secondaryLink = cfg.heroSecondaryBtnLink?.trim() || "/collections";

  const isExternal = (l: string) => /^https?:\/\//i.test(l);

  // The primary "See Collection" button smooth-scrolls down to the home
  // page's Collections section (anchor #collections in CollectionGrid).
  // The built-in default target was "/products" — treat an unset link and
  // the saved default as "scroll to the section below"; any other custom
  // link configured in the admin panel navigates instead. Falls back to the
  // /collections page if the section isn't on the page (no categories yet).
  const primaryScrolls =
    !cfg.heroPrimaryBtnLink?.trim() || primaryLink === "/products";
  const scrollToCollections = () => {
    const el = document.getElementById("collections");
    if (el) {
      const rect = el.getBoundingClientRect();
      const offsetTop = window.pageYOffset + rect.top - 60; // scroll 60px further down
      window.scrollTo({ top: offsetTop, behavior: "smooth" });
    } else {
      window.location.href = "/collections";
    }
  };

  const altFor = (img: HeroImage, i: number) =>
    img.alt?.trim() || `${line2} — image ${i + 1}`;

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <section className="relative w-full bg-[#F4F4F2] select-none flex items-center overflow-hidden pt-24 pb-14 lg:pt-0 lg:pb-0 lg:min-h-[calc(100dvh-4rem)]">
      {/* lg:mt-16 (64px) on a vertically-centered flex item shifts the whole
          hero (text + image) down 32px on normal viewports — 16px higher than
          the previous ½-inch position; on very short viewports it grows,
          never clips. */}
      <div className="max-w-[1440px] mx-auto px-6 lg:px-12 w-full grid grid-cols-1 lg:grid-cols-[45fr_55fr] gap-8 lg:gap-12 items-center lg:mt-16">
        {/* ── Left: 45% — label, heading, description, buttons
            (indent on desktop pulls the text block toward the image,
            matching the reference's balanced proportions) ── */}
        <div className="flex flex-col justify-center text-left space-y-5 lg:space-y-6 lg:pl-10 xl:pl-16">
          <span className="font-inter text-[11px] sm:text-[12px] uppercase tracking-[0.3em] font-medium text-[#495464]/70">
            {eyebrow}
          </span>

          <h1 className="font-inter text-[#495464] leading-[1.08] tracking-[-0.015em] text-[36px] sm:text-[42px] lg:text-[52px]">
            {line1.split(/\s+/).filter(Boolean).map((word, i) => (
              <span key={`line1-${i}`} className="block font-bold">
                {word}
              </span>
            ))}
            {line2.split(/\s+/).filter(Boolean).map((word, i) => (
              <span key={i} className="block font-bold">
                {word}
              </span>
            ))}
          </h1>

          <p className="font-inter text-[13px] sm:text-[14px] leading-relaxed text-[#495464] max-w-[420px] font-normal">
            {description}
          </p>

          {showButtons && (
            <div className="flex flex-row flex-wrap items-center gap-3 pt-1">
              {primaryScrolls ? (
                <a
                  href="#collections"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToCollections();
                  }}
                  className="inline-flex items-center justify-center px-6 py-3 bg-[#495464] text-white font-inter text-[11px] uppercase tracking-[0.2em] font-medium hover:bg-[#363E4B] transition-colors"
                >
                  {primaryText}
                </a>
              ) : isExternal(primaryLink) ? (
                <a
                  href={primaryLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-6 py-3 bg-[#495464] text-white font-inter text-[11px] uppercase tracking-[0.2em] font-medium hover:bg-[#363E4B] transition-colors"
                >
                  {primaryText}
                </a>
              ) : (
                <Link
                  href={primaryLink}
                  className="inline-flex items-center justify-center px-6 py-3 bg-[#495464] text-white font-inter text-[11px] uppercase tracking-[0.2em] font-medium hover:bg-[#363E4B] transition-colors"
                >
                  {primaryText}
                </Link>
              )}

              {isExternal(secondaryLink) ? (
                <a
                  href={secondaryLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-6 py-3 bg-transparent border border-[rgba(187,191,202,0.3)] text-[#495464] font-inter text-[11px] uppercase tracking-[0.2em] font-medium hover:bg-[#495464]/5 hover:border-[#495464] transition-colors"
                >
                  {secondaryText}
                </a>
              ) : (
                <Link
                  href={secondaryLink}
                  className="inline-flex items-center justify-center px-6 py-3 bg-transparent border border-[rgba(187,191,202,0.3)] text-[#495464] font-inter text-[11px] uppercase tracking-[0.2em] font-medium hover:bg-[#495464]/5 hover:border-[#495464] transition-colors"
                >
                  {secondaryText}
                </Link>
              )}
            </div>
          )}
        </div>

        {/* ── Right: 55% — 3D Coverflow carousel ── */}
        <div className="w-full min-w-0 flex flex-col items-center translate-y-4 lg:translate-y-8">
          <div
            className="relative w-full max-w-[460px] aspect-[1.15/1] sm:aspect-square flex items-center justify-center overflow-visible touch-pan-y"
            style={{ perspective: "1200px" }}
            onTouchStart={canCarousel ? onTouchStart : undefined}
            onTouchEnd={canCarousel ? onTouchEnd : undefined}
            aria-roledescription="carousel"
            aria-label={`${line2} gallery`}
          >
            {images.map((img, i) => {
              const rawOffset = i - current;
              const half = images.length / 2;
              const offset =
                images.length > 1
                  ? rawOffset > half
                    ? rawOffset - images.length
                    : rawOffset < -half
                      ? rawOffset + images.length
                      : rawOffset
                  : 0;
              const isCenter = offset === 0;
              const isSide = Math.abs(offset) === 1;
              const sideDirection = offset < 0 ? -1 : 1;
              const opacity = isCenter ? 1 : isSide ? 0.5 : 0;
              const scale = isCenter ? 1 : 0.68;
              const rotateY = 0;
              const translateZ = isCenter ? 50 : -80;

              return (
                <div
                  key={`${img.url}-${i}`}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none [--coverflow-side-offset:40%] lg:[--coverflow-side-offset:48%]"
                  style={{
                    opacity,
                    zIndex: isCenter ? 3 : isSide ? 2 : 0,
                    transform: isCenter
                      ? `translateX(0) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`
                      : `translateX(calc(${sideDirection} * var(--coverflow-side-offset))) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    transformOrigin: "center center",
                    transformStyle: "preserve-3d",
                    transition: prefersReducedMotion
                      ? "none"
                      : `transform ${COVERFLOW_TRANSITION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1), opacity ${COVERFLOW_TRANSITION_MS}ms ease`,
                  }}
                  aria-hidden={!isCenter}
                >
                  <div className="relative w-full h-full">
                    <Image
                      src={img.url}
                      alt={altFor(img, i)}
                      fill
                      sizes="(min-width: 1280px) 40vw, (min-width: 1024px) 50vw, 88vw"
                      priority={isCenter}
                      className={`object-contain object-center p-2 sm:p-4 ${
                        isCenter ? "" : "drop-shadow-[0_18px_18px_rgba(73,84,100,0.16)]"
                      }`}
                    />
                  </div>
                </div>
              );
            })}
            {canCarousel && (
              <>
                <button
                  onClick={handlePrev}
                  type="button"
                  className="absolute left-[24%] top-[84%] z-10 hidden -translate-x-1/2 -translate-y-1/2 cursor-pointer px-3 py-2 text-4xl font-light leading-none text-[#495464] transition-opacity hover:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#495464] focus-visible:ring-offset-4 md:block"
                  aria-label="Previous image"
                >
                  ‹
                </button>
                <button
                  onClick={handleNext}
                  type="button"
                  className="absolute right-[24%] top-[84%] z-10 hidden translate-x-1/2 -translate-y-1/2 cursor-pointer px-3 py-2 text-4xl font-light leading-none text-[#495464] transition-opacity hover:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#495464] focus-visible:ring-offset-4 md:block"
                  aria-label="Next image"
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}