"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

export interface WishlistProduct {
  id: string;
  name: string;
  price: number;
  images?: string[];
  [key: string]: any;
}

interface WishlistContextType {
  /** Product ids currently in the signed-in user's persisted wishlist. */
  wishlistedIds: Set<string>;
  /** Full product records for the wishlisted items (for the account section). */
  products: WishlistProduct[];
  /** True once the current user's wishlist has been loaded from the server. */
  loaded: boolean;
  isWishlisted: (productId: string) => boolean;
  /**
   * Add (default) or remove a product. Optimistic + persisted to
   * user_wishlist (Postgres) via POST /api/wishlist. Guest clicks are
   * rejected with a sign-in prompt toast (state unchanged).
   */
  toggleWishlist: (productId: string, remove?: boolean) => Promise<boolean>;
  /** Refresh from the server (e.g. after the account wishlist section unmounts). */
  refresh: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());
  const [products, setProducts] = useState<WishlistProduct[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setWishlistedIds(new Set());
      setProducts([]);
      setLoaded(true);
      return;
    }
    try {
      const res = await fetch("/api/wishlist", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const ids: string[] = Array.isArray(data.productIds) ? data.productIds : [];
      setWishlistedIds(new Set(ids));
      setProducts(Array.isArray(data.products) ? data.products : []);
    } catch {
      // Keep whatever is shown — a failed read never wipes the local view.
    } finally {
      setLoaded(true);
    }
  }, [user]);

  // Load (or clear) on user change — survives refreshes because the truth
  // is the user_wishlist table, not client state.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const isWishlisted = useCallback((productId: string) => wishlistedIds.has(productId), [wishlistedIds]);

  const toggleWishlist = useCallback(
    async (productId: string, remove = false): Promise<boolean> => {
      if (!user) {
        showToast("Sign in to save pieces to your wishlist.", "info");
        return false;
      }

      const next = !remove && !wishlistedIds.has(productId) ? true : remove ? false : !wishlistedIds.has(productId);
      // Optimistic update (instant heart feedback)
      setWishlistedIds((prev) => {
        const s = new Set(prev);
        if (next) s.add(productId);
        else s.delete(productId);
        return s;
      });
      if (!next) {
        setProducts((prev) => prev.filter((p) => p.id !== productId));
      }

      try {
        const res = await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ productId, remove }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          // Server is the truth — reconcile (also syncs the products list).
          if (next && !products.some((p) => p.id === productId)) {
            refresh();
          }
          return next;
        }
        throw new Error("wishlist persistence failed");
      } catch {
        // Roll back the optimistic change on failure (never fake success).
        setWishlistedIds((prev) => {
          const s = new Set(prev);
          if (next) s.delete(productId);
          else s.add(productId);
          return s;
        });
        showToast("Couldn't save your wishlist change — try again.", "error");
        return !next;
      }
    },
    [user, wishlistedIds, products, refresh, showToast]
  );

  return (
    <WishlistContext.Provider
      value={{ wishlistedIds, products, loaded, isWishlisted, toggleWishlist, refresh }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
