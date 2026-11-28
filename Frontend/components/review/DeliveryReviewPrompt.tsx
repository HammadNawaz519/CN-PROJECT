"use client";

import React, { useEffect, useState } from "react";
import ReviewModal from "@/components/review/ReviewModal";

/**
 * Post-delivery rating prompt.
 *
 * Global, app-level: mounted once in the root layout so it runs when the
 * user *opens* the site. If they have a DELIVERED order with an item they
 * haven't reviewed yet, it auto-opens the shared ReviewModal as the first
 * thing they see.
 *
 * - Skips admin pages (no nagging while doing admin work).
 * - Guests get a 401 from /api/orders and never see it.
 * - Dismissals are remembered per-order in localStorage, so a closed prompt
 *   does not re-nag on the next open. The per-item "Review" action on the
 *   Account page is untouched — this is only the courtesy nudge.
 */

const SEEN_KEY = "shopy_delivery_review_prompt_seen";

function getSeenOrders(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function markSeen(orderId: string) {
  try {
    const seen = getSeenOrders();
    if (!seen.includes(orderId)) seen.push(orderId);
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* storage unavailable — just don't persist the dismissal */
  }
}

interface PendingReview {
  product: {
    id: string;
    name: string;
    image?: string;
    size?: string;
    color?: string;
  };
  orderId: string;
  orderNumber: string;
  orderItemId?: string;
}

export default function DeliveryReviewPrompt() {
  const [target, setTarget] = useState<PendingReview | null>(null);

  useEffect(() => {
    let mounted = true;

    async function check() {
      // Never prompt on the admin console.
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
        return;
      }

      try {
        const [ordersRes, eligRes] = await Promise.all([
          fetch("/api/orders"),
          fetch("/api/reviews/eligibility"),
        ]);

        // Not signed in (401) or failed — nothing to prompt for.
        if (!ordersRes.ok) return;
        const ordersData = await ordersRes.json();

        let reviewed = new Set<string>();
        if (eligRes.ok) {
          const ed = await eligRes.json();
          if (Array.isArray(ed.reviewedProductIds)) {
            reviewed = new Set(ed.reviewedProductIds.map(String));
          }
        }

        const seen = getSeenOrders();
        const orders = ordersData.orders || [];

        // First delivered order that still has an unreviewed item and that
        // the client hasn't already dismissed this prompt for.
        for (const o of orders) {
          if (String(o.status || "").toUpperCase() !== "DELIVERED") continue;
          if (seen.includes(o.id)) continue;
          const item = (o.items || []).find(
            (it: any) => it.productId && !reviewed.has(String(it.productId))
          );
          if (item) {
            if (mounted) {
              setTarget({
                product: {
                  id: item.productId,
                  name: item.name,
                  image: item.image,
                  size: item.size,
                  color: item.color,
                },
                orderId: o.id,
                orderNumber: o.orderNumber,
                orderItemId: item.id,
              });
              // Remember this order so a dismissed (X) prompt won't re-nag.
              markSeen(o.id);
            }
            break;
          }
        }
      } catch {
        /* offline or transient error — stay quiet, never block the app */
      }
    }

    check();
    return () => {
      mounted = false;
    };
  }, []);

  if (!target) return null;

  // Reuse the existing review modal verbatim — its backdrop-click and the
  // top-right X already make closing optional (we don't force the user).
  return (
    <ReviewModal
      isOpen={true}
      onClose={() => setTarget(null)}
      product={target.product}
      orderId={target.orderId}
      orderNumber={target.orderNumber}
      orderItemId={target.orderItemId}
    />
  );
}
