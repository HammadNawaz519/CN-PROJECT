"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Product } from "@/lib/data/products";
import ProductCard from "../product/ProductCard";

interface FeaturedProductsProps {
  initialProducts?: any[];
  initialConfig?: any;
}

export default function FeaturedProducts({
  initialProducts = [],
  initialConfig,
}: FeaturedProductsProps) {
  const products: Product[] = (initialProducts || []).slice(0, 8);

  if (products.length === 0) {
    return null;
  }

  const headline = {
    title: initialConfig?.featuredTitle || "Featured Essentials",
    subtitle: initialConfig?.featuredSubtitle || "SELECTION OF THE SEASON",
  };

  // We duplicate the product array enough times to ensure seamless infinite looping.
  const repeats = useMemo(() => {
    if (products.length === 0) return 1;
    return Math.max(4, Math.ceil(16 / products.length));
  }, [products.length]);

  const duplicatedProducts = useMemo(() => {
    const list: { product: Product; key: string }[] = [];
    for (let r = 0; r < repeats; r++) {
      products.forEach((p, idx) => {
        list.push({ product: p, key: `${p.id}-rep-${r}-${idx}` });
      });
    }
    return list;
  }, [products, repeats]);

  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const posRef = useRef<number>(0);
  const speedRef = useRef<number>(0.85);
  const loopWidthRef = useRef<number>(0);
  const isHoveredRef = useRef<boolean>(false);
  const isTouchedRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(true);
  const prefersReducedMotionRef = useRef<boolean>(false);

  const [isHovered, setIsHovered] = useState(false);
  const [isTouched, setIsTouched] = useState(false);

  useEffect(() => {
    isHoveredRef.current = isHovered;
  }, [isHovered]);

  useEffect(() => {
    isTouchedRef.current = isTouched;
  }, [isTouched]);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  const updateLoopWidth = () => {
    if (trackRef.current && repeats > 0) {
      const totalWidth = trackRef.current.scrollWidth;
      const loopWidth = totalWidth / repeats;
      loopWidthRef.current = loopWidth;
      if (posRef.current === 0 && loopWidth > 0) {
        posRef.current = -loopWidth;
      }
    }
  };

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    prefersReducedMotionRef.current = motionQuery.matches;

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = e.matches;
    };
    motionQuery.addEventListener("change", handleMotionChange);

    updateLoopWidth();
    const resizeObserver = new ResizeObserver(() => {
      updateLoopWidth();
    });
    if (trackRef.current) {
      resizeObserver.observe(trackRef.current);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isVisibleRef.current = entry.isIntersecting;
        });
      },
      { threshold: 0.05 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    let animationFrameId: number;

    const BASE_SPEED = 0.85; // Normal speed (pixels/frame)
    const SLOW_SPEED = 0.08; // Hover/Touch slow speed (pixels/frame)

    const animate = () => {
      if (isVisibleRef.current) {
        const targetSpeed = prefersReducedMotionRef.current
          ? 0
          : isHoveredRef.current || isTouchedRef.current
          ? SLOW_SPEED
          : BASE_SPEED;

        // Smooth speed transition (lerp)
        speedRef.current += (targetSpeed - speedRef.current) * 0.05;

        if (!isDraggingRef.current && Math.abs(speedRef.current) > 0.0001) {
          posRef.current += speedRef.current; // Move rightward

          const loopW = loopWidthRef.current;
          if (loopW > 0) {
            if (posRef.current >= 0) {
              posRef.current -= loopW;
            } else if (posRef.current <= -2 * loopW) {
              posRef.current += loopW;
            }
          }

          if (trackRef.current) {
            trackRef.current.style.transform = `translate3d(${posRef.current}px, 0, 0)`;
          }
        }
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      observer.disconnect();
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [repeats]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    setIsTouched(true);
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartPosRef.current = posRef.current;
    isDraggingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = currentX - touchStartXRef.current;
    const deltaY = currentY - touchStartYRef.current;

    if (!isDraggingRef.current) {
      if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
          isDraggingRef.current = true;
        }
      }
    }

    if (isDraggingRef.current) {
      posRef.current = touchStartPosRef.current + deltaX;

      const loopW = loopWidthRef.current;
      if (loopW > 0) {
        while (posRef.current >= 0) {
          posRef.current -= loopW;
        }
        while (posRef.current <= -2 * loopW) {
          posRef.current += loopW;
        }
      }

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${posRef.current}px, 0, 0)`;
      }
    }
  };

  const handleTouchEnd = () => {
    setIsTouched(false);
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    isDraggingRef.current = false;
  };

  return (
    <section className="py-14 lg:py-20 bg-[#F4F4F2] text-[#495464] overflow-hidden flex flex-col">
      <div className="w-full max-w-[1720px] self-stretch mx-auto px-6 lg:px-12">
        {/* Header */}
        <div className="w-full grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-2 mb-8 pb-3 border-b border-[#BBBFCA]/30 text-left">
          <div className="text-left">
            <span className="text-xs uppercase tracking-widest text-[#495464]/90 block mb-1.5 font-medium">
              {headline.subtitle}
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#495464]">
              {headline.title}
            </h2>
          </div>
          <Link
            href="/products"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-medium text-[#495464] hover:opacity-70 transition-opacity md:justify-self-end"
          >
            <span>View All Pieces</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Continuous Infinite Horizontal Carousel - vertically centered in section */}
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden select-none py-3 flex items-center justify-center"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <div
          ref={trackRef}
          className="flex gap-4 lg:gap-5 w-max will-change-transform"
          style={{ transform: `translate3d(${posRef.current}px, 0, 0)` }}
        >
          {duplicatedProducts.map(({ product, key }) => (
            <div
              key={key}
              className="w-[260px] sm:w-[285px] lg:w-[335px] flex-shrink-0"
            >
              <ProductCard product={product} aspectClass="aspect-[4/5]" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
