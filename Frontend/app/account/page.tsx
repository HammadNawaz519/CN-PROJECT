"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useWishlist } from "@/context/WishlistContext";
import { formatPrice } from "@/lib/utils";
import { User, Package, LogOut, Loader2, ArrowRight, ShieldCheck, ExternalLink, Star, CheckCircle2, Ban, Heart, ChevronDown } from "lucide-react";

// A clean collapsible card for the account's data sections (Your Orders /
// Your Reviews / Wishlist). Tapping the header expands/collapses it so the
// page never shows one long unorganised wall.
function AccordionCard({
  title,
  eyebrow,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  eyebrow?: string;
  count?: number | string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState<boolean>(defaultOpen);
  return (
    <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 shadow-sm overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[#E8E8E8]/60 transition-colors"
        aria-expanded={open}
      >
        <div className="min-w-0">
          {eyebrow && (
            <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 font-semibold block">
              {eyebrow}
            </span>
          )}
          <span className="font-serif text-lg font-medium text-[#495464] inline-flex items-center gap-2">
            {title}
            {typeof count === "number" && count > 0 && (
              <span className="text-[10px] font-mono text-[#495464]/60">({count})</span>
            )}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#495464]/60 flex-shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="px-5 pb-5 pt-0 space-y-4">{children}</div>}
    </div>
  );
}
import ReviewModal from "@/components/review/ReviewModal";
import StarRating from "@/components/ui/StarRating";
import { ConfirmModal } from "@/components/admin/ConfirmModal";

// Orders a customer may still cancel (i.e. before they are dispatched and
// before the order is booked with PostEx). Must mirror the server gate in
// app/api/orders/[id]/cancel.
const CANCELLABLE_STATUSES = new Set([
  "VERIFYING_PAYMENT",
  "AWAITING_PAYMENT_VERIFICATION",
  "VERIFIED",
  "CONFIRMED",
  "PREPARING",
  "PROCESSING",
]);

function statusLabel(status: string): string {
  const s = String(status || "").toUpperCase();
  switch (s) {
    case "VERIFYING_PAYMENT":
    case "AWAITING_PAYMENT_VERIFICATION":
      return "Verifying Payment";
    case "VERIFIED":
      return "Verified";
    case "CONFIRMED":
      return "Confirmed";
    case "PREPARING":
    case "PROCESSING":
      return "Preparing";
    case "SHIPPED":
      return "Shipped";
    case "OUT_FOR_DELIVERY":
      return "Out for Delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    case "RETURN_REQUESTED":
      return "Return Requested";
    case "RETURNED":
      return "Returned";
    case "REFUNDED":
      return "Refunded";
    default:
      return status || "—";
  }
}

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { showToast } = useToast();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [myReviews, setMyReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const { products: wishlistProducts, toggleWishlist } = useWishlist();
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [reviewedProductIds, setReviewedProductIds] = useState<Set<string>>(new Set());
  const [activeReviewTarget, setActiveReviewTarget] = useState<{
    product: any;
    orderId: string;
    orderNumber: string;
    orderItemId?: string;
  } | null>(null);

  useEffect(() => {
    document.title = "Account | SHOPY";
  }, []);

  // Background check for unauthorized visitors
  useEffect(() => {
    if (!loading && !user) {
      window.location.replace("/login?redirect=/account");
    }
  }, [user, loading]);

  // Fetch orders and review eligibility when user is authenticated
  useEffect(() => {
    let isMounted = true;

    async function fetchUserOrders() {
      if (!user) return;
      try {
        const [ordersRes, reviewRes] = await Promise.all([
          fetch("/api/orders"),
          fetch("/api/reviews/eligibility"),
        ]);

        if (ordersRes.ok) {
          const data = await ordersRes.json();
          if (isMounted) {
            setOrders(data.orders || []);
          }
        }

        if (reviewRes.ok) {
          const reviewData = await reviewRes.json();
          if (isMounted && Array.isArray(reviewData.reviewedProductIds)) {
            setReviewedProductIds(new Set(reviewData.reviewedProductIds));
          }
        }
      } catch {
        if (isMounted) {
          setOrders([]);
        }
      } finally {
        if (isMounted) {
          setLoadingOrders(false);
        }
      }
    }

    if (user) {
      fetchUserOrders();
    } else if (!loading) {
      setLoadingOrders(false);
    }

    return () => {
      isMounted = false;
    };
  }, [user, loading]);

  // The client's own published reviews (for the "Your Reviews" section),
  // newest first — same ordering the reviews section uses on product pages.
  useEffect(() => {
    let isMounted = true;
    async function fetchMyReviews() {
      if (!user) {
        setLoadingReviews(false);
        return;
      }
      try {
        const res = await fetch("/api/reviews/mine");
        if (res.ok && isMounted) {
          const data = await res.json();
          setMyReviews(data.reviews || []);
        }
      } catch {
        if (isMounted) setMyReviews([]);
      } finally {
        if (isMounted) setLoadingReviews(false);
      }
    }
    fetchMyReviews();
    return () => {
      isMounted = false;
    };
  }, [user]);

  // Remove a piece from the persisted wishlist (used by the Wishlist section).
  const removeFromWishlist = (productId: string) => {
    void toggleWishlist(productId, true);
  };

  // Customer-initiated cancellation (pre-dispatch only). The server re-checks
  // ownership + dispatch state, so this can't cancel an order that has
  // already gone out. A genuine Yes/No confirmation dialog (ConfirmModal)
  // gates it — no silent or accidental cancels.
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);

  const requestCancelOrder = (ord: any) => {
    setCancelTarget(ord);
  };

  const confirmCancelOrder = async () => {
    if (!cancelTarget) return;
    const ord = cancelTarget;
    setCancelTarget(null);
    setCancellingId(ord.id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(ord.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setOrders((prev) => prev.map((o) => (o.id === ord.id ? { ...o, status: "CANCELLED" } : o)));
        showToast("Order cancelled.", "success");
      } else {
        showToast(data.error || "Could not cancel this order.", "error");
      }
    } catch {
      showToast("Network error — could not cancel the order.", "error");
    } finally {
      setCancellingId(null);
    }
  };

  // If initial load with no cached user and still validating
  if (loading && !user) {
    return (
      <div className="min-h-[60vh] pt-20 pb-20 flex flex-col justify-center items-center bg-[#F4F4F2] text-[#495464] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-[#495464]" />
        <span className="text-xs uppercase tracking-widest text-[#495464]/60">
          Loading Client Account...
        </span>
      </div>
    );
  }

  // If verified unauthenticated
  if (!user) {
    return (
      <div className="min-h-[60vh] pt-20 pb-20 flex flex-col justify-center items-center bg-[#F4F4F2] text-[#495464] px-6 text-center space-y-6">
        <span className="text-xs uppercase tracking-widest text-[#495464]/60 font-medium">
          ACCOUNT ACCESS REQUIRED
        </span>
        <h1 className="font-serif text-3xl font-medium text-[#495464]">
          Sign in to your client account
        </h1>
        <p className="text-xs text-[#495464]/70 tracking-wider uppercase max-w-sm">
          Please sign in to view your orders, saved preferences, and atelier membership.
        </p>
        <Link
          href="/login?redirect=/account"
          className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-8 py-3.5 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors"
        >
          <span>Sign In to Account</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="pt-20 pb-20 bg-[#F4F4F2] text-[#495464]">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-12 animate-page-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between py-6 border-b border-[#BBBFCA]/30 mb-12 gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#495464]/60 block mb-1 font-medium">
              CLIENT DASHBOARD
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#495464]">
              Welcome, {user.name}
            </h1>
            <p className="text-xs text-[#495464]/70 tracking-wider mt-1">{user.email}</p>
          </div>

          {/* Top-right: admin shortcut only. Sign out lives at the bottom
              of the page (single, deliberate place). */}
          {user.role === "admin" && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-4 py-2 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors"
            >
              <span>Admin Operations</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Orders History */}
          <div className="lg:col-span-8 space-y-6">
            {/* YOUR ORDERS — collapsible; tap the header to expand/collapse */}
            <AccordionCard
              title="Your Orders"
              eyebrow="Order history"
              count={orders.length}
              defaultOpen
            >
            {loadingOrders ? (
              <div className="space-y-4">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="bg-[#E8E8E8]/30 border border-[#BBBFCA]/30 p-6 animate-pulse space-y-3"
                  >
                    <div className="h-4 bg-[#BBBFCA]/40 rounded w-1/3"></div>
                    <div className="h-3 bg-[#BBBFCA]/30 rounded w-1/2"></div>
                    <div className="h-10 bg-[#BBBFCA]/20 rounded"></div>
                  </div>
                ))}
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-8 text-center space-y-3">
                <Package className="w-8 h-8 text-[#495464]/50 mx-auto" />
                <p className="font-serif text-lg text-[#495464]">No previous orders</p>
                <p className="text-xs text-[#495464]/60 tracking-wider">
                  You haven&apos;t placed an order yet with this account.
                </p>
                <Link
                  href="/products"
                  className="inline-block mt-4 bg-[#495464] text-[#F4F4F2] px-6 py-2.5 text-xs uppercase tracking-widest hover:bg-[#363E4B] transition-colors"
                >
                  Browse Catalogue
                </Link>
              </div>
            ) : (
              <div className="space-y-6">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-6 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#BBBFCA]/20 pb-3">
                      <div>
                        <span className="font-serif text-base font-semibold text-[#495464]">
                          {ord.orderNumber}
                        </span>
                        <p className="text-[11px] text-[#495464]/60 tracking-wider">
                          Placed on {new Date(ord.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[9px] uppercase tracking-widest font-semibold px-2.5 py-1 ${
                            ["CANCELLED", "REFUNDED", "RETURNED", "RETURN_REQUESTED"].includes(
                              String(ord.status || "").toUpperCase()
                            )
                              ? "bg-rose-100 text-rose-700 border border-rose-200"
                              : "bg-[#495464] text-[#F4F4F2]"
                          }`}
                        >
                          {statusLabel(ord.status)}
                        </span>
                        <Link
                          href={`/order-confirmation/${ord.id}`}
                          className="text-xs uppercase tracking-widest text-[#495464] hover:underline ml-2"
                        >
                          View Details &rarr;
                        </Link>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {ord.items &&
                        ord.items.map((item: any, idx: number) => {
                          const isDelivered = ord.status === "DELIVERED";
                          const hasReviewed = item.productId && reviewedProductIds.has(item.productId);

                          return (
                            <div
                              key={idx}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs tracking-wider py-1.5 border-b border-[#BBBFCA]/15 last:border-0"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-medium text-[#495464] block truncate">
                                  {item.quantity}x {item.name} {item.size ? `(${item.size})` : ""}
                                </span>
                                <span className="text-[11px] text-[#495464]/60">
                                  {formatPrice(item.price * item.quantity)}
                                </span>
                              </div>

                              {/* Review Action (Only on DELIVERED orders) */}
                              {isDelivered && (
                                <div className="flex-shrink-0 self-start sm:self-auto">
                                  {hasReviewed ? (
                                    <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wider font-semibold text-[#495464] bg-[#E8E8E8] border border-[#BBBFCA]/60 px-2.5 py-1">
                                      <CheckCircle2 className="w-3 h-3 text-[#495464]" />
                                      <span>Reviewed</span>
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() =>
                                        setActiveReviewTarget({
                                          product: {
                                            id: item.productId,
                                            name: item.name,
                                            image: item.image,
                                            size: item.size,
                                            color: item.color,
                                          },
                                          orderId: ord.id,
                                          orderNumber: ord.orderNumber,
                                          orderItemId: item.id,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-[#F4F4F2] bg-[#495464] hover:bg-[#363E4B] px-3 py-1 transition-colors shadow-xs"
                                    >
                                      <Star className="w-3 h-3 fill-[#F4F4F2]" />
                                      <span>Review</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>

                    <div className="flex justify-between items-center pt-3 border-t border-[#BBBFCA]/20 text-xs font-semibold text-[#495464]">
                      <span>Total Amount:</span>
                      <span className="font-serif text-sm">{formatPrice(ord.total)}</span>
                    </div>

                    {/* Cancel option — available only before dispatch and
                        before the order is booked with PostEx (courier owns
                        the lifecycle after booking). */}
                    {CANCELLABLE_STATUSES.has(String(ord.status || "").toUpperCase()) &&
                      !ord.postexTrackingNumber && (
                      <div className="pt-3 border-t border-[#BBBFCA]/20">
                        <button
                          onClick={() => requestCancelOrder(ord)}
                          disabled={cancellingId === ord.id}
                          className="inline-flex items-center gap-1.5 border border-[#BBBFCA] px-3 py-1.5 text-[10px] uppercase tracking-widest font-semibold text-[#495464] hover:bg-[#495464] hover:text-[#F4F4F2] disabled:opacity-50 transition-colors"
                        >
                          {cancellingId === ord.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Ban className="w-3 h-3" />
                          )}
                          <span>{cancellingId === ord.id ? "Cancelling..." : "Cancel Order"}</span>
                        </button>
                        <span className="text-[10px] text-[#495464]/50 block mt-1.5">
                          Cancellation is available until the order is dispatched.
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            </AccordionCard>

            {/* Your Reviews — this client's published reviews, newest first */}
            <AccordionCard
              title="Your Reviews"
              eyebrow="Your evaluations"
              count={myReviews.length}
            >
              {loadingReviews ? (
                <div className="py-8 text-center text-xs tracking-wider uppercase text-[#495464]/60">
                  Loading your reviews...
                </div>
              ) : myReviews.length === 0 ? (
                <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-6 text-center space-y-2">
                  <p className="font-serif text-base text-[#495464]">No reviews yet</p>
                  <p className="text-xs text-[#495464]/60 tracking-wider">
                    Reviews appear here after your delivered orders are reviewed.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {myReviews.map((rev: any) => (
                    <div
                      key={rev.id}
                      className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <Link
                          href={`/product/${rev.productId}`}
                          className="font-serif text-sm font-medium text-[#495464] hover:underline"
                        >
                          {rev.productName || "This piece"}
                        </Link>
                        <div className="flex items-center gap-2">
                          <StarRating rating={rev.rating} size="sm" />
                          <span className="text-[10px] font-mono text-[#495464]/60">
                            {new Date(rev.createdAt).toLocaleDateString("en-US", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                      {rev.comment && (
                        <p className="text-xs sm:text-[13px] text-[#495464] leading-relaxed">
                          &ldquo;{rev.comment}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </AccordionCard>

            {/* Wishlist — pieces saved from the product hearts, persisted
                per user in the user_wishlist table */}
            <AccordionCard
              title="Wishlist"
              eyebrow="Saved pieces"
              count={wishlistProducts.length}
            >
              {wishlistProducts.length === 0 ? (
                <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-6 text-center space-y-2">
                  <p className="font-serif text-base text-[#495464]">Nothing saved yet</p>
                  <p className="text-xs text-[#495464]/60 tracking-wider">
                    Tap the heart on any piece to keep it here for later.
                  </p>
                  <Link
                    href="/products"
                    className="inline-block mt-3 bg-[#495464] text-[#F4F4F2] px-6 py-2.5 text-xs uppercase tracking-widest hover:bg-[#363E4B] transition-colors"
                  >
                    Browse Catalogue
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {wishlistProducts.map((p: any) => (
                    <div key={p.id} className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 overflow-hidden">
                      <div className="relative aspect-[3/4] bg-[#E8E8E8]">
                        <Image
                          src={Array.isArray(p.images) && p.images[0] ? p.images[0] : p.image || "/editorial-craft.jpg"}
                          alt={p.name}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          className="object-cover"
                        />
                        <button
                          onClick={() => removeFromWishlist(p.id)}
                          className="absolute top-2 right-2 w-7 h-7 bg-white/90 text-rose-600 flex items-center justify-center shadow-sm hover:bg-white transition-colors"
                          aria-label="Remove from wishlist"
                        >
                          <Heart className="w-3.5 h-3.5 fill-rose-600 text-rose-600" />
                        </button>
                      </div>
                      <div className="p-3 space-y-1.5">
                        <Link
                          href={`/product/${p.id}`}
                          className="font-serif text-xs font-medium text-[#495464] hover:underline line-clamp-1 block"
                        >
                          {p.name}
                        </Link>
                        <span className="text-[11px] text-[#495464]/80">{formatPrice(p.price)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AccordionCard>
          </div>

          {/* Right: Account Summary */}
          <div className="lg:col-span-4 space-y-6">
            <h2 className="font-serif text-xl font-medium text-[#495464] pb-2 border-b border-[#BBBFCA]/30">
              Client Profile
            </h2>
            <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-6 space-y-4 shadow-sm">
              <div className="text-xs space-y-3.5 text-[#495464]/80 tracking-wider">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 font-semibold block mb-0.5">
                    Full Name
                  </span>
                  <span className="font-medium text-[#495464] text-sm block">
                    {user.name}
                  </span>
                </div>
                <div className="pt-3 border-t border-[#BBBFCA]/20">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 font-semibold block mb-0.5">
                    Email Address
                  </span>
                  <span className="font-medium text-[#495464] text-sm block break-all">
                    {user.email}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar — sign out from the bottom of the account page
            (stacks vertically on small phones so the button never gets
            squeezed off-screen) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-6 mt-4 border-t border-[#BBBFCA]/30">
          <span className="text-[11px] text-[#495464]/60 tracking-wider min-w-0 break-all">
            Signed in as {user.email}
          </span>
          <button
            onClick={() => logout()}
            className="inline-flex items-center justify-center gap-2 border border-[#BBBFCA] px-5 py-2.5 text-xs uppercase tracking-widest font-medium text-[#495464] hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors sm:self-auto"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Cancel Order Confirmation (in-app Yes/No dialog — reliable in the
          app webview, unlike window.confirm which can be blocked) */}
      {cancelTarget && (
        <ConfirmModal
          isOpen={Boolean(cancelTarget)}
          title={`Cancel ${cancelTarget.orderNumber}?`}
          description="This order will be marked as Cancelled and will not be prepared or delivered."
          secondaryNote="You can only cancel until the order is dispatched. Once it ships, it can't be cancelled from here."
          confirmLabel="Yes, cancel it"
          cancelLabel="No, keep it"
          isDanger
          isLoading={cancellingId === cancelTarget.id}
          onConfirm={confirmCancelOrder}
          onCancel={() => setCancelTarget(null)}
        />
      )}

      {/* Review Modal for Verified Delivered Orders */}
      {activeReviewTarget && (
        <ReviewModal
          isOpen={Boolean(activeReviewTarget)}
          onClose={() => setActiveReviewTarget(null)}
          product={activeReviewTarget.product}
          orderId={activeReviewTarget.orderId}
          orderNumber={activeReviewTarget.orderNumber}
          orderItemId={activeReviewTarget.orderItemId}
          onSuccess={(createdReview) => {
            if (createdReview?.productId) {
              setReviewedProductIds((prev) => new Set([...prev, createdReview.productId]));
            }
          }}
        />
      )}
    </div>
  );
}
