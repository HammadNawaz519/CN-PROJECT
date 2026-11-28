"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";

export interface UnseenOrderSummary {
  id: string;
  orderNumber: string;
  createdAt: string;
}

interface UnseenServerResult {
  /** Exact persisted unseen total (the badge number). */
  unseenCount: number;
  /** Unseen order metadata (capped list from the server). */
  orders: UnseenOrderSummary[];
}

interface AdminOrderNotificationContextType {
  /** Persisted unseen total — only ever sourced from the server, never zeroed locally. */
  unseenCount: number;
  /** Persisted unseen orders (metadata, capped). */
  unseenOrders: UnseenOrderSummary[];
  /** Re-read the persisted unseen state (GET /unseen). Safe to call anywhere. */
  refreshUnseen: () => Promise<void>;
  /**
   * Apply a server result directly (e.g. the POST /seen response, which
   * carries the authoritative remaining unseen total) — no extra request.
   */
  applyUnseenResult: (result: UnseenServerResult) => void;
  /**
   * The Orders page reports the order ids it actually rendered on a
   * successful load. They are accumulated in a visit-scoped set and
   * persisted as read state ONLY when the admin genuinely leaves the
   * Orders route — never on load, rerender, filter change or remount.
   */
  registerPresentedOrderIds: (ids: string[]) => void;
}

const BROADCAST_CHANNEL_NAME = "shopy_admin_orders_channel";

const AdminOrderNotificationContext = createContext<AdminOrderNotificationContextType>({
  unseenCount: 0,
  unseenOrders: [],
  refreshUnseen: async () => {},
  applyUnseenResult: () => {},
  registerPresentedOrderIds: () => {},
});

export function useAdminOrderNotification() {
  return useContext(AdminOrderNotificationContext);
}

export function AdminOrderNotificationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [unseenCount, setUnseenCount] = useState<number>(0);
  const [unseenOrders, setUnseenOrders] = useState<UnseenOrderSummary[]>([]);

  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const isFetchingRef = useRef<boolean>(false);

  // Visit-scoped set of order ids actually presented to the admin on the
  // Orders page during the current visit. Accumulated by
  // registerPresentedOrderIds; persisted as read state only on a genuine
  // navigation away from the Orders route.
  const presentedIdsRef = useRef<Set<string>>(new Set());
  const isOnOrdersPage =
    pathname === "/admin/orders" || pathname.startsWith("/admin/orders/");
  // Tracks the previous "on Orders" state so we can detect genuine route
  // transitions (enter/leave). Initialised to the current value so a
  // mount on / off the Orders page never registers as a transition.
  const wasOnOrdersRef = useRef<boolean>(isOnOrdersPage);

  // Single source of truth: the badge states are ONLY ever set from server
  // responses. Nothing here computes counts from timestamps and nothing
  // locally zeros the badge — a reviewed order is reviewed forever, because
  // its read row persists in admin_order_reads (Postgres), not in client state.
  const applyUnseenResult = useCallback((result: UnseenServerResult) => {
    const orders = Array.isArray(result?.orders) ? result.orders : [];
    setUnseenOrders(orders);
    setUnseenCount(typeof result?.unseenCount === "number" ? result.unseenCount : orders.length);
  }, []);

  // Re-read the persisted unseen state. One in-flight guard so polling,
  // focus and navigation can't stack requests.
  const refreshUnseen = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const res = await fetch("/api/admin/orders/unseen", { cache: "no-store" });
      if (!res.ok) {
        // Server/DB error: keep the last known state. Never clear the
        // badge on a failed read.
        return;
      }
      const data = await res.json();
      applyUnseenResult({
        unseenCount: typeof data.unseenCount === "number" ? data.unseenCount : 0,
        orders: Array.isArray(data.orders) ? data.orders : [],
      });
    } catch (err) {
      console.error("[ADMIN NOTIFICATION FETCH ERROR]", err);
    } finally {
      isFetchingRef.current = false;
    }
  }, [applyUnseenResult]);

  // Report which order ids the Orders page actually rendered. Accumulated
  // into the visit-scoped set (union). No state write — nothing re-renders.
  const registerPresentedOrderIds = useCallback((ids: string[]) => {
    for (const raw of ids) {
      const id = String(raw || "").trim();
      if (id) presentedIdsRef.current.add(id);
    }
  }, []);

  // Persist the current visit's presented ids as read state (POST /seen).
  // Idempotent + insert-only on the server, so retries are safe. On success
  // the badge is refreshed from the server's authoritative remaining count;
  // on failure the set is KEPT so a later leave/navigation retries it.
  const persistPresentedOrders = useCallback(async () => {
    const ids = Array.from(presentedIdsRef.current);
    // Nothing was presented this visit: no-op. This also makes Strict Mode
    // remounts (which can run cleanup paths) harmless — they carry no ids.
    if (ids.length === 0) return;
    try {
      const res = await fetch("/api/admin/orders/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orderIds: ids }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        applyUnseenResult({
          unseenCount: typeof data?.unseenCount === "number" ? data.unseenCount : 0,
          orders: [],
        });
        broadcastOrdersMarkedSeen();
        // Successfully persisted: the ids are now read state.
        presentedIdsRef.current = new Set();
      }
      // Non-ok / throw: keep the set for a later retry. No false tick.
    } catch {}
  }, [applyUnseenResult]);

  // Detect GENUINE enter/leave of the Orders route via the router's
  // pathname. A filter or status-tab change does NOT move the pathname, so
  // it can never be mistaken for leaving. Neither can a component remount
  // (the ref is re-initialised to the current value, so mount is not a
  // transition).
  useEffect(() => {
    const was = wasOnOrdersRef.current;
    wasOnOrdersRef.current = isOnOrdersPage;

    if (!was && isOnOrdersPage) {
      // Fresh Orders visit: clean visit-scoped presented set. Any ids that
      // failed to persist last time are re-presented (and re-registered) by
      // this visit's successful load, so nothing is lost.
      presentedIdsRef.current = new Set();
    } else if (was && !isOnOrdersPage) {
      // Genuine leave of the Orders section: persist the presented ids.
      void persistPresentedOrders();
    }
  }, [isOnOrdersPage, persistPresentedOrders]);

  // Leaving the admin section ENTIRELY (storefront, logout) unmounts this
  // provider instead of changing the admin route, so the transition effect
  // above never fires — persist the pending ids on unmount. Strict Mode
  // safe: the guard no-ops when the presented set is empty (which it is on
  // every synthetic remount), and persistence is idempotent insert-only.
  const persistLatestRef = useRef(persistPresentedOrders);
  useEffect(() => {
    persistLatestRef.current = persistPresentedOrders;
  }, [persistPresentedOrders]);
  useEffect(() => {
    return () => {
      if (presentedIdsRef.current.size > 0) {
        void persistLatestRef.current();
      }
    };
  }, []);

  // Cross-tab sync (same device): when one tab persists read state, the
  // others re-read the server truth instead of guessing locally.
  useEffect(() => {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastChannelRef.current = channel;

        channel.onmessage = (event) => {
          if (event.data?.type === "ORDERS_MARKED_SEEN" || event.data?.type === "NEW_ORDER_ARRIVED") {
            refreshUnseen();
          }
        };
      } catch {}
    }

    return () => {
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
      }
    };
  }, [refreshUnseen]);

  // Initial read + periodic refresh while the tab is visible + immediate
  // refresh when the tab regains focus. One interval, one listener — no
  // duplicate polling. The count always comes from the persisted
  // admin_order_reads state, so it is identical after navigation, refresh,
  // sign-out and sign-in.
  useEffect(() => {
    refreshUnseen();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        refreshUnseen();
      }
    }, 20000);

    const handleFocus = () => {
      refreshUnseen();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshUnseen]);

  return (
    <AdminOrderNotificationContext.Provider
      value={{
        unseenCount,
        unseenOrders,
        refreshUnseen,
        applyUnseenResult,
        registerPresentedOrderIds,
      }}
    >
      {children}
    </AdminOrderNotificationContext.Provider>
  );
}

/**
 * Sibling tabs re-read the server after read state was persisted on a
 * navigation away from the Orders section.
 */
export function broadcastOrdersMarkedSeen() {
  try {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ type: "ORDERS_MARKED_SEEN" });
      // Close only after the message has had a chance to flush — an
      // immediate close() can drop it.
      setTimeout(() => channel.close(), 0);
    }
  } catch {}
}
