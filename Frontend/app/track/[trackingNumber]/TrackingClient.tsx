"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatPrice } from "@/lib/utils";
import {
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Loader2,
  ArrowLeft,
  MapPin,
  Calendar,
  RefreshCw,
  ExternalLink,
} from "lucide-react";

const POSTEX_STATUS_ORDER: Record<string, number> = {
  "Booked": 1,
  "Picked by PostEx": 2,
  "En-route to PostEx Warehouse": 3,
  "PostEx Warehouse": 4,
  "Out for Delivery": 5,
  "Attempted": 6,
  "Delivered": 7,
  "Returned": 8,
  "Out for Return": 9,
  "Return Accepted": 10,
  "Cancelled": 11,
  "Expired": 12,
  "Unbooked": 0,
  "Un-Assigned By Me": 0,
  "Delivery Under Review": 3,
};

function formatPostexDate(dateStr: string | undefined): string {
  if (!dateStr) return "—";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function getStatusIcon(status: string): React.ReactNode {
  const s = status.toLowerCase();
  if (s.includes("delivered") && !s.includes("return")) {
    return <CheckCircle2 className="w-5 h-5 text-emerald-600" />;
  }
  if (s.includes("return")) {
    return <Package className="w-5 h-5 text-amber-600" />;
  }
  if (s === "cancelled" || s === "expired") {
    return <XCircle className="w-5 h-5 text-rose-600" />;
  }
  if (s.includes("out for delivery")) {
    return <Truck className="w-5 h-5 text-blue-600" />;
  }
  if (s.includes("picked") || s.includes("en-route") || s.includes("warehouse")) {
    return <Truck className="w-5 h-5 text-[#495464]" />;
  }
  return <Package className="w-5 h-5 text-[#495464]/50" />;
}

function getStatusColor(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("delivered") && !s.includes("return")) return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (s.includes("return")) return "text-amber-700 bg-amber-50 border-amber-200";
  if (s === "cancelled" || s === "expired") return "text-rose-700 bg-rose-50 border-rose-200";
  if (s.includes("out for delivery")) return "text-blue-700 bg-blue-50 border-blue-200";
  if (s.includes("picked") || s.includes("en-route") || s.includes("warehouse") || s.includes("booked")) return "text-[#495464] bg-[#E8E8E8] border-[#BBBFCA]";
  return "text-[#495464]/60 bg-[#F4F4F2] border-[#BBBFCA]/50";
}

interface TrackingEvent {
  status: string;
  timestamp: string;
  location?: string;
  notes?: string;
  code?: string;
}

interface TrackingData {
  trackingNumber: string;
  orderNumber?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  cityName?: string;
  orderStatus: string;
  orderDate?: string;
  orderPickupDate?: string;
  orderDeliveryDate?: string;
  transactionStatus?: string;
  transactionStatusHistory?: Array<{
    transactionStatusMessage: string;
    transactionStatusMessageCode: string;
  }>;
  items?: number;
  invoicePayment?: number;
  upfrontPayment?: number;
  upfrontPaymentDate?: string;
  reservePayment?: number;
  reservePaymentDate?: string;
  balancePayment?: number;
  transactionFee?: number;
  transactionTax?: number;
  reversalFee?: number;
  reversalTax?: number;
  merchantName?: string;
}

export default function TrackingPage({ params }: { params: { trackingNumber: string } }) {
  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const trackingNumber = params.trackingNumber;

  const fetchTracking = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    if (!isRefresh) setLoading(true);
    setError(null);

    try {
      // First try to get from our API which may have cached data
      const res = await fetch(`/api/track/${encodeURIComponent(trackingNumber)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.tracking) {
          setTracking(data.tracking);
        } else {
          setError(data.error || "Tracking not found");
        }
      } else if (res.status === 404) {
        setError("Tracking number not found. Please verify the number and try again.");
      } else {
        setError("Failed to load tracking information");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTracking();
  }, [trackingNumber]);

  const events: TrackingEvent[] = tracking?.transactionStatusHistory
    ?.map((h) => ({
      status: h.transactionStatusMessage,
      timestamp: h.transactionStatusMessageCode || "",
      code: h.transactionStatusMessageCode,
    }))
    .sort((a, b) => (POSTEX_STATUS_ORDER[a.status] || 0) - (POSTEX_STATUS_ORDER[b.status] || 0)) || [];

  const currentStatus = tracking?.transactionStatus || tracking?.orderStatus || "Unknown";

  if (loading) {
    return (
      <div className="min-h-[70vh] pt-20 pb-20 flex flex-col justify-center items-center bg-[#F4F4F2] text-[#495464] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-[#495464]" />
        <span className="text-xs uppercase tracking-widest text-[#495464]/60">Loading tracking...</span>
        <p className="text-xs text-[#495464]/50 tracking-wider">{trackingNumber}</p>
      </div>
    );
  }

  if (error && !tracking) {
    return (
      <div className="pt-20 pb-20 bg-[#F4F4F2] text-[#495464]">
        <div className="max-w-md mx-auto px-6 text-center">
          <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h1 className="font-serif text-2xl mb-2">Tracking Not Found</h1>
          <p className="text-xs text-[#495464]/70 tracking-wider uppercase mb-6">
            {error}
          </p>
          <Link
            href="/account"
            className="inline-block bg-[#495464] text-[#F4F4F2] px-8 py-3 text-xs uppercase tracking-widest"
          >
            Back to Account
          </Link>
        </div>
      </div>
    );
  }

  const isDelivered = currentStatus?.toLowerCase().includes("delivered") && !currentStatus?.toLowerCase().includes("return");
  const isReturned = currentStatus?.toLowerCase().includes("return");
  const isCancelled = currentStatus?.toLowerCase() === "cancelled" || currentStatus?.toLowerCase() === "expired";
  const isInTransit = !isDelivered && !isReturned && !isCancelled;

  return (
    <div className="pt-20 pb-20 bg-[#F4F4F2] text-[#495464]">
      <div className="max-w-3xl mx-auto px-6 animate-page-in">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <Link
            href="/account"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-medium text-[#495464]/70 hover:text-[#495464] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Orders</span>
          </Link>
          <button
            onClick={() => fetchTracking(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-medium text-[#495464]/70 hover:text-[#495464] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Tracking Number Card */}
        <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-6 space-y-4 mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-widest text-[#495464]/60 block mb-1 font-medium">
                Tracking Number
              </span>
              <p className="font-mono text-lg font-semibold text-[#495464] tracking-wide">{trackingNumber}</p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] uppercase tracking-wider font-semibold border ${getStatusColor(currentStatus)}`}
              >
                {getStatusIcon(currentStatus)}
                <span>{currentStatus}</span>
              </span>
            </div>
          </div>

          {tracking?.orderNumber && (
            <div className="pt-4 border-t border-[#BBBFCA]/30">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Order Number</span>
                  <span className="font-medium text-[#495464]">{tracking.orderNumber}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Order Date</span>
                  <span className="font-medium text-[#495464]">{formatPostexDate(tracking.orderDate)}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Pickup Date</span>
                  <span className="font-medium text-[#495464]">{formatPostexDate(tracking.orderPickupDate)}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Delivery Date</span>
                  <span className="font-medium text-[#495464]">{formatPostexDate(tracking.orderDeliveryDate)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#BBBFCA]/30 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Pieces</span>
              <span className="font-medium text-[#495464]">{tracking?.items || "—"}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Collect Amount</span>
              <span className="font-medium text-[#495464]">{tracking?.invoicePayment ? formatPrice(tracking.invoicePayment) : "—"}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Upfront Paid</span>
              <span className="font-medium text-[#495464]">{tracking?.upfrontPayment ? formatPrice(tracking.upfrontPayment) : "—"}</span>
            </div>
          </div>
        </div>

        {/* Shipment Details */}
        <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-6 space-y-4 mb-8">
          <h3 className="font-serif text-lg font-medium text-[#495464]">Shipment Details</h3>
          <div className="space-y-3 text-sm">
            {tracking?.customerName && (
              <div className="flex items-center gap-2 text-[#495464]/80">
                <Package className="w-4 h-4 text-[#495464]/50" />
                <span><strong>Recipient:</strong> {tracking.customerName}</span>
              </div>
            )}
            {tracking?.customerPhone && (
              <div className="flex items-center gap-2 text-[#495464]/80">
                <Package className="w-4 h-4 text-[#495464]/50" />
                <span><strong>Phone:</strong> {tracking.customerPhone}</span>
              </div>
            )}
            {tracking?.deliveryAddress && (
              <div className="flex items-start gap-2 text-[#495464]/80">
                <MapPin className="w-4 h-4 text-[#495464]/50 mt-0.5" />
                <span><strong>Address:</strong> {tracking.deliveryAddress}</span>
              </div>
            )}
            {tracking?.cityName && (
              <div className="flex items-center gap-2 text-[#495464]/80">
                <MapPin className="w-4 h-4 text-[#495464]/50" />
                <span><strong>City:</strong> {tracking.cityName}</span>
              </div>
            )}
          </div>
        </div>

        {/* Tracking Timeline */}
        <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-6 space-y-6">
          <h3 className="font-serif text-lg font-medium text-[#495464]">Tracking Timeline</h3>

          {events.length === 0 ? (
            <div className="text-center py-12 text-[#495464]/60">
              <Package className="w-12 h-12 mx-auto mb-3 text-[#BBBFCA]" />
              <p className="font-serif text-base">No tracking events yet</p>
              <p className="text-xs tracking-wider uppercase mt-1">Events will appear here once the courier scans the shipment</p>
            </div>
          ) : (
            <div className="space-y-4">
              {events.map((event, index) => {
                const isCurrent = index === events.length - 1;
                const isCompleted = index < events.length - 1;
                const order = POSTEX_STATUS_ORDER[event.status] || 0;

                return (
                  <div
                    key={`${event.status}-${event.timestamp}-${index}`}
                    className={`flex gap-4 relative ${isCurrent ? "current" : ""}`}
                  >
                    <div className="flex flex-col items-center flex-shrink-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center z-10 border-2 ${
                          isCurrent
                            ? "bg-[#495464] border-[#495464]"
                            : isCompleted
                            ? "bg-emerald-600 border-emerald-600"
                            : "bg-[#E8E8E8] border-[#BBBFCA]"
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-white" />
                        ) : (
                          getStatusIcon(event.status)
                        )}
                      </div>
                      {index < events.length - 1 && (
                        <div className="w-0.5 h-full mt-1 bg-emerald-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className={`font-medium text-sm ${isCurrent ? "text-[#495464]" : "text-[#495464]/80"}`}>
                            {event.status}
                          </p>
                          {event.notes && (
                            <p className="text-[11px] text-[#495464]/60 mt-0.5">{event.notes}</p>
                          )}
                        </div>
                        <div className="flex flex-col items-end text-right min-w-[140px]">
                          <time className="text-[10px] text-[#495464]/50 font-mono whitespace-nowrap">
                            {formatPostexDate(event.timestamp)}
                          </time>
                          {event.code && (
                            <span className="text-[9px] uppercase tracking-wider text-[#495464]/40 font-mono">
                              Code: {event.code}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Current status indicator if no events yet or in progress */}
              {isInTransit && events.length > 0 && (
                <div className="flex gap-4 pt-2">
                  <div className="flex flex-col items-center flex-shrink-0">
                    <div className="w-8 h-8 rounded-full bg-[#495464]/20 border-2 border-[#495464] animate-pulse flex items-center justify-center z-10">
                      <Truck className="w-4 h-4 text-[#495464]" />
                    </div>
                  </div>
                  <div className="flex-1 pt-1">
                    <p className="font-medium text-sm text-[#495464]">Shipment in transit</p>
                    <p className="text-xs text-[#495464]/60">Your order is on the way. Check back for updates.</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Payment / COD Info */}
        {(tracking?.upfrontPayment || tracking?.reservePayment || tracking?.balancePayment || tracking?.invoicePayment) && (
          <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-6 space-y-4 mt-8">
            <h3 className="font-serif text-lg font-medium text-[#495464]">Payment Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              {tracking?.invoicePayment !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Total to Collect</span>
                  <span className="font-semibold text-[#495464]">{formatPrice(tracking.invoicePayment)}</span>
                </div>
              )}
              {tracking?.upfrontPayment !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Upfront Paid</span>
                  <span className="font-semibold text-emerald-700">{formatPrice(tracking.upfrontPayment)}</span>
                  {tracking?.upfrontPaymentDate && (
                    <span className="text-[10px] text-[#495464]/50 block mt-0.5">{formatPostexDate(tracking.upfrontPaymentDate)}</span>
                  )}
                </div>
              )}
              {tracking?.reservePayment !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Reserve Payment</span>
                  <span className="font-semibold text-blue-700">{formatPrice(tracking.reservePayment)}</span>
                  {tracking?.reservePaymentDate && (
                    <span className="text-[10px] text-[#495464]/50 block mt-0.5">{formatPostexDate(tracking.reservePaymentDate)}</span>
                  )}
                </div>
              )}
              {tracking?.balancePayment !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Balance Due</span>
                  <span className="font-semibold text-amber-700">{formatPrice(tracking.balancePayment)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Courier Charges */}
        {(tracking?.transactionFee !== undefined || tracking?.transactionTax !== undefined) && (
          <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-6 space-y-4 mt-8">
            <h3 className="font-serif text-lg font-medium text-[#495464]">Courier Charges</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              {tracking?.transactionFee !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Delivery Fee</span>
                  <span className="font-semibold text-[#495464]">{formatPrice(tracking.transactionFee)}</span>
                </div>
              )}
              {tracking?.transactionTax !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Courier Service Tax</span>
                  <span className="font-semibold text-[#495464]">{formatPrice(tracking.transactionTax)}</span>
                </div>
              )}
              {tracking?.reversalFee !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Reversal Fee</span>
                  <span className="font-semibold text-rose-700">{formatPrice(tracking.reversalFee)}</span>
                </div>
              )}
              {tracking?.reversalTax !== undefined && (
                <div className="bg-[#F4F4F2] p-3 rounded border border-[#BBBFCA]/30">
                  <span className="text-[10px] uppercase tracking-widest text-[#495464]/60 block mb-0.5">Reversal Tax</span>
                  <span className="font-semibold text-rose-700">{formatPrice(tracking.reversalTax)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-10 text-center space-y-3">
          <p className="text-xs text-[#495464]/60 tracking-wider">
            Tracking information provided by PostEx Pakistan
          </p>
          <Link
            href={`https://www.postex.pk/track/${trackingNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-medium text-[#495464]/70 hover:text-[#495464] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View on PostEx Website</span>
          </Link>
        </div>
      </div>
    </div>
  );
}