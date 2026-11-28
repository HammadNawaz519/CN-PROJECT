"use client";

import React, { useEffect, useState, useRef } from "react";
import { Star, Loader2, MessageSquarePlus } from "lucide-react";
import StarRating from "@/components/ui/StarRating";
import ReviewModal from "@/components/review/ReviewModal";
import { ProductReview, ProductRatingSummary } from "@/lib/db/store";

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  productImage?: string;
  initialReviews?: ProductReview[];
  initialSummary?: {
    averageRating: number;
    reviewCount: number;
    distribution?: { 5: number; 4: number; 3: number; 2: number; 1: number };
  };
}

export default function ProductReviewsSection({
  productId,
  productName,
  productImage,
  initialReviews,
  initialSummary,
}: ProductReviewsSectionProps) {
  const [reviews, setReviews] = useState<ProductReview[]>(initialReviews || []);
  const [summary, setSummary] = useState<ProductRatingSummary>({
    averageRating: initialSummary?.averageRating || 0,
    reviewCount: initialSummary?.reviewCount || initialReviews?.length || 0,
    distribution: initialSummary?.distribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [loading, setLoading] = useState(false);

  const [eligibility, setEligibility] = useState<{
    authenticated: boolean;
    eligible: boolean;
    hasReviewed: boolean;
    orderId?: string;
    orderNumber?: string;
    orderItemId?: string;
    review?: any;
  }>({ authenticated: false, eligible: false, hasReviewed: false });

  const [modalOpen, setModalOpen] = useState(false);

  const isFirstMount = useRef(true);

  // Reviews are always shown newest-first (single arrangement — the old
  // "Most Recent / Highest / Lowest" sort filter was removed on purpose).
  const fetchReviewsData = async () => {
    try {
      setLoading(true);
      const res = await fetch(
        `/api/reviews?productId=${encodeURIComponent(productId)}&sort=newest`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setReviews(data.reviews || []);
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      // network error — keep existing data shown
    } finally {
      setLoading(false);
    }
  };

  const checkEligibility = async () => {
    // Skip the round-trip entirely for guests — read the client auth cookie cheaply
    if (typeof document !== "undefined" && !document.cookie.includes("shopy_client_auth=1")) {
      return;
    }
    try {
      const res = await fetch(`/api/reviews/eligibility?productId=${encodeURIComponent(productId)}`);
      if (res.ok) {
        const data = await res.json();
        setEligibility(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      // SSR data already hydrated — skip the initial network fetch
      if (initialReviews && initialReviews.length > 0) return;
    }
    fetchReviewsData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    checkEligibility();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const handleReviewCreated = (newReview: any) => {
    setReviews((prev) => [newReview, ...prev]);
    setEligibility((prev) => ({ ...prev, eligible: false, hasReviewed: true, review: newReview }));
    fetchReviewsData();
  };

  const totalReviews = summary.reviewCount;
  const avgScore = summary.averageRating || 0;

  return (
    <section id="ratings-and-reviews" className="mt-16 sm:mt-20 pt-10 border-t border-[#BBBFCA]/30 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#BBBFCA]/30 pb-4">
        <div>
          <span className="text-[10px] uppercase tracking-[0.25em] text-[#495464]/60 font-semibold block mb-1">
            CLIENT EVALUATIONS
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#495464]">
            Ratings &amp; Reviews
          </h2>
        </div>

        {eligibility.eligible && eligibility.orderId && eligibility.orderNumber && (
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 bg-[#495464] text-[#F4F4F2] px-5 py-2.5 text-[11px] uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors self-start sm:self-auto shadow-xs"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Write a Review</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-4 bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-5 sm:p-7 space-y-6">
          <div className="text-center space-y-2">
            <span className="font-serif text-4xl sm:text-5xl font-medium text-[#495464] block">
              {totalReviews > 0 ? avgScore.toFixed(1) : "0.0"}
            </span>
            <div className="flex justify-center">
              <StarRating rating={avgScore} size="md" />
            </div>
            <p className="text-xs text-[#495464]/70 tracking-wider">
              {totalReviews > 0
                ? `Based on ${totalReviews} ${totalReviews === 1 ? "review" : "reviews"}`
                : "No reviews yet"}
            </p>
          </div>

          <div className="space-y-2 pt-4 border-t border-[#BBBFCA]/30 text-xs">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary.distribution[star as keyof typeof summary.distribution] || 0;
              const percentage = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-[11px] text-[#495464]">
                  <span className="w-8 font-mono text-[10px] text-[#495464]/80 flex items-center justify-end gap-0.5">
                    {star} <Star className="w-2.5 h-2.5 fill-[#495464] text-[#495464]" />
                  </span>
                  <div className="flex-1 h-2 bg-[#BBBFCA]/30 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#495464] rounded-full transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="w-9 text-right font-mono text-[10px] text-[#495464]/60">
                    {percentage}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {reviews.length > 0 && (
            <div className="flex items-center justify-between gap-4 pb-2 border-b border-[#BBBFCA]/20">
              <span className="text-xs uppercase tracking-wider text-[#495464]/70 font-medium">
                {reviews.length} {reviews.length === 1 ? "Review" : "Reviews"} • Newest First
              </span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-[#495464]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#495464]" />
              <p className="text-xs tracking-wider uppercase mt-2">Loading reviews...</p>
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-12 bg-[#E8E8E8]/30 border border-dashed border-[#BBBFCA]/60 p-6 text-center">
              <p className="font-serif text-base text-[#495464]">Be the first to review this piece</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-[#E8E8E8]/30 border border-[#BBBFCA]/40 p-4 sm:p-6 space-y-3 transition-colors hover:bg-[#E8E8E8]/50"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <StarRating rating={rev.rating} size="sm" />
                    <span className="text-[10px] font-mono text-[#495464]/60 tracking-wider">
                      {new Date(rev.createdAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>

                  <p className="text-xs sm:text-[13px] text-[#495464] leading-relaxed tracking-normal font-normal">
                    &ldquo;{rev.comment}&rdquo;
                  </p>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#BBBFCA]/20 text-xs">
                    <span className="font-medium text-[#495464]">{rev.customerName}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {eligibility.eligible && eligibility.orderId && eligibility.orderNumber && (
        <ReviewModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          product={{ id: productId, name: productName, image: productImage }}
          orderId={eligibility.orderId}
          orderNumber={eligibility.orderNumber}
          orderItemId={eligibility.orderItemId}
          onSuccess={handleReviewCreated}
        />
      )}
    </section>
  );
}
