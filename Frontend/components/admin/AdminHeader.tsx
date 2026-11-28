"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Menu, Database, HardDrive, RefreshCw, Layers, Trash2, KeyRound, AlertTriangle, X, Loader2 } from "lucide-react";
import { useAdminNav } from "./AdminLayoutClient";
import { useAuth } from "@/context/AuthContext";

interface AdminHeaderProps {
  title: string;
  subtitle?: string;
  onOpenMobileMenu?: () => void;
}

interface StorageMetrics {
  dbSizeBytes: number;
  dbSizeFormatted: string;
  /** Image bytes still stored in Postgres (legacy rows only). */
  mediaSizeBytes: number;
  mediaSizeFormatted: string;
  mediaCount: number;
  /** Image bytes stored in the Supabase Storage bucket. */
  bucketUsedBytes: number;
  bucketUsedFormatted: string;
  bucketCount: number;
  /** db − media-in-DB: the actual data tables. */
  dataSizeBytes: number;
  dataSizeFormatted: string;
  productImagesCount: number;
  productsCount: number;
  ordersCount: number;
  timestamp: string;
}

// In-memory module-level singleton cache across admin page transitions (Zero redundant requests)
let cachedStorage: StorageMetrics | null = null;
let lastFetchTime = 0;
const CLIENT_CACHE_TTL = 3 * 60 * 1000; // 3 minutes memory cache

// Supabase plan quotas (account level, not readable from SQL).
// These match the owner's Supabase plan as of 2026-10-27 — verify against
// the Supabase dashboard after any plan change and update here.
const DB_QUOTA_BYTES = 0.5 * 1024 ** 3; // 500 MB PostgreSQL database
const BUCKET_QUOTA_BYTES = 1 * 1024 ** 3; // 1 GB storage bucket

function formatQuotaBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toFixed(1).replace(/\.0$/, "") + " GB";
  if (bytes >= 1024 ** 2) return Math.round(bytes / 1024 ** 2) + " MB";
  return Math.round(bytes / 1024) + " MB";
}

function usagePercent(usedBytes: number, quotaBytes: number): number {
  if (quotaBytes <= 0) return 0;
  return Math.min(100, Math.max(0, (usedBytes / quotaBytes) * 100));
}

/** Minimal usage bar matching the admin palette (track + fill + % label). */
function UsageBar({ used, quota }: { used: number; quota: number }) {
  const pct = usagePercent(used, quota);
  return (
    <div className="mt-1">
      <div className="h-1 rounded-full bg-[#BBBFCA]/30 overflow-hidden">
        <div className="h-full rounded-full bg-[#495464] transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[9px] font-mono text-[#495464]/60">
        <span>{pct.toFixed(1)}% used · {formatQuotaBytes(Math.max(0, quota - used))} free</span>
        <span>of {formatQuotaBytes(quota)}</span>
      </div>
    </div>
  );
}

export default function AdminHeader({ title, subtitle, onOpenMobileMenu }: AdminHeaderProps) {
  const { openMobileMenu } = useAdminNav();
  const [storage, setStorage] = useState<StorageMetrics | null>(cachedStorage);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  // DB reset state machine — gated by the admin's DB-wipe password (a
  // credential separate from the login password). A wrong/missing password
  // auto-logs the admin out (per product requirement) instead of looping.
  //   idle -> arming (enter wipe password; first-time admins set it here)
  //        -> running -> done / error (wrong password => logout)
  const [resetStep, setResetStep] = useState<
    "idle" | "arming" | "running" | "done" | "error"
  >("idle");
  const [resetError, setResetError] = useState<string | null>(null);
  const [wipePassword, setWipePassword] = useState("");
  const [wipePwSet, setWipePwSet] = useState<boolean | null>(null);
  const [newWipePw, setNewWipePw] = useState("");
  const [newWipePw2, setNewWipePw2] = useState("");
  const { logout } = useAuth();

  const fetchStorage = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && cachedStorage && now - lastFetchTime < CLIENT_CACHE_TTL) {
      setStorage(cachedStorage);
      return;
    }

    try {
      setIsRefreshing(true);
      const res = await fetch(`/api/admin/storage${force ? "?refresh=true" : ""}`);
      if (res.ok) {
        const data = await res.json();
        if (data.storage) {
          cachedStorage = data.storage;
          lastFetchTime = Date.now();
          setStorage(data.storage);
        }
      }
    } catch {
      // Silently maintain existing state
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Final confirmation: POSTs the typed word. The server still requires
  // { confirm: "RESET" } in the body, so a stray request or a misclick can
  // First load: learn whether this admin has a wipe password set, so the
  // reset panel can either ask for it or ask the admin to set one.
  useEffect(() => {
    fetchStorage(false);
    fetch("/api/admin/security/wipe-password")
      .then((r) => r.json())
      .then((d) => setWipePwSet(Boolean(d?.set)))
      .catch(() => setWipePwSet(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set (first time) or update the wipe password from this panel.
  const handleSetWipePassword = useCallback(async () => {
    if (newWipePw.length < 8 || newWipePw !== newWipePw2) return;
    setResetStep("running");
    setResetError(null);
    try {
      const res = await fetch("/api/admin/security/wipe-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ newPassword: newWipePw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setWipePwSet(true);
      setNewWipePw("");
      setNewWipePw2("");
      setResetStep("arming");
    } catch (err) {
      setResetStep("error");
      setResetError(err instanceof Error ? err.message : "Could not set wipe password.");
    }
  }, [newWipePw, newWipePw2]);

  // Final confirmation: POSTs the wipe password. Wrong/missing password
  // (server codes WIPE_PASSWORD_WRONG / WIPE_PASSWORD_NOT_SET) => the admin
  // is logged out automatically, per the product requirement.
  const handleResetDb = useCallback(async () => {
    if (resetStep !== "arming" || !wipePassword) return;
    setResetStep("running");
    setResetError(null);
    try {
      const res = await fetch("/api/admin/db/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ confirm: "RESET", wipePassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "WIPE_PASSWORD_WRONG" || data.code === "WIPE_PASSWORD_NOT_SET") {
          // Wrong or unset wipe password => drop the admin session entirely.
          logout();
          return;
        }
        throw new Error(data.detail ? `Database reset failed: ${data.detail}` : data.error || `HTTP ${res.status}`);
      }
      setWipePassword("");
      setResetStep("done");
      // The wipe changes the numbers - refresh the pill metrics.
      cachedStorage = null;
      lastFetchTime = 0;
      fetchStorage(true);
    } catch (err) {
      setResetStep("error");
      setResetError(err instanceof Error ? err.message : "Reset failed");
    }
  }, [resetStep, wipePassword, fetchStorage, logout]);

  const handleToggle = onOpenMobileMenu || openMobileMenu;

  // The DB-reset confirmation modal (centered, same style as the delete
  // confirmation popups). Shown for arming/running/error; closes on success
  // (done) or cancel. Wrong wipe password => auto-logout (in handleResetDb).
  const modalOpen =
    resetStep === "arming" || resetStep === "running" || resetStep === "error";

  const closeResetModal = () => {
    setResetStep("idle");
    setWipePassword("");
    setNewWipePw("");
    setNewWipePw2("");
    setResetError(null);
  };

  return (
    <header
      className="h-[calc(4rem+env(safe-area-inset-top,0px))] bg-[#F4F4F2] border-b border-[#BBBFCA]/40 px-4 sm:px-6 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between sticky top-0 z-20 select-none"
    >
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          onClick={handleToggle}
          className="lg:hidden p-1.5 text-[#495464] hover:bg-[#E8E8E8] transition-colors rounded-xs"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <h1 className="font-serif text-lg sm:text-xl font-medium text-[#495464] tracking-wide">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[10px] uppercase tracking-widest text-[#495464]/60 hidden sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right Side: Real PostgreSQL & Supabase Storage Indicator */}
      <div className="relative flex items-center gap-3">
        {storage && (
          <div
            className="relative"
            onMouseEnter={() => setShowDetails(true)}
            onMouseLeave={() => setShowDetails(false)}
          >
            {/* Elegant Compact Storage Pill — click toggles the details
                 (touch-friendly); hover already shows it on desktop */}
            <div
              className="flex items-center gap-2 bg-[#E8E8E8]/90 hover:bg-[#E8E8E8] border border-[#BBBFCA]/60 px-2.5 py-1.5 text-[#495464] transition-colors cursor-pointer rounded-xs shadow-2xs"
              onClick={() => setShowDetails((v) => !v)}
            >
              <Database className="w-3.5 h-3.5 text-[#495464]/80 flex-shrink-0" />
              <div className="flex items-center gap-1.5 text-[11px] font-mono tracking-tight font-medium">
                <span className="text-[#495464]/80">DB:</span>
                <span className="font-semibold text-[#495464]">{storage.dbSizeFormatted}</span>
                <span className="text-[#BBBFCA] hidden sm:inline">•</span>
                <span className="text-[#495464]/80 hidden sm:inline">Media:</span>
                <span className="font-semibold text-[#495464] hidden sm:inline">
                  {storage.mediaSizeFormatted}
                </span>
              </div>

              {/* Manual Refresh Button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  fetchStorage(true);
                }}
                disabled={isRefreshing}
                title="Refresh Storage Metrics"
                className="ml-1 p-0.5 text-[#495464]/60 hover:text-[#495464] transition-colors"
                aria-label="Refresh storage metrics"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isRefreshing ? "animate-spin text-[#495464]" : ""}`}
                />
              </button>
            </div>

            {/* Tap/click-away dismiss layer (mobile: the popover is toggled by
                 tap, so anything outside it closes it) */}
            {showDetails && (
              <div
                className="fixed inset-0 z-40"
                aria-hidden="true"
                onClick={() => setShowDetails(false)}
              />
            )}

            {/* Hover + Click Breakdown Popover */}
            {showDetails && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-[#F4F4F2] border border-[#BBBFCA] shadow-xl p-3.5 z-50 text-[#495464] text-xs animate-fadeIn space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#BBBFCA]/40 pb-2">
                  <span className="text-[10px] uppercase tracking-widest font-semibold text-[#495464]/80">
                    System Storage Metrics
                  </span>
                  <span className="text-[9px] font-mono text-[#495464]/50">
                    {new Date(storage.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                {/* Separate figures keep legacy database bytes distinct from
                    current Supabase Storage usage and each plan quota. */}
                <div className="space-y-2.5 text-[11px]">
                  {/* 1. PostgreSQL database vs its 5 GB quota */}
                  <div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <Database className="w-3 h-3 text-[#495464]/60" />
                        PostgreSQL Database:
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.dbSizeFormatted} / {formatQuotaBytes(DB_QUOTA_BYTES)}
                      </span>
                    </div>
                    <UsageBar used={storage.dbSizeBytes} quota={DB_QUOTA_BYTES} />

                    <div className="flex justify-between items-center pl-5 mt-1.5">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <span className="text-[#495464]/30">└</span>
                        <HardDrive className="w-3 h-3 text-[#495464]/60" />
                        Legacy Media Bytes (DB):
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.mediaSizeFormatted} ({storage.mediaCount} files)
                      </span>
                    </div>

                    <div className="flex justify-between items-center pl-5 mt-1">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <span className="text-[#495464]/30">└</span>
                        <Layers className="w-3 h-3 text-[#495464]/60" />
                        Data Tables (DB − Media):
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.dataSizeFormatted}
                      </span>
                    </div>
                  </div>

                  {/* 2. Supabase storage bucket vs its 1 GB quota (separate
                          resource from the 500 MB database) */}
                  <div className="pt-2 border-t border-[#BBBFCA]/30">
                    <div className="flex justify-between items-center">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <HardDrive className="w-3 h-3 text-[#495464]/60" />
                        Storage Bucket (shopy):
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.bucketUsedFormatted} ({storage.bucketCount}) / {formatQuotaBytes(BUCKET_QUOTA_BYTES)}
                      </span>
                    </div>
                    <UsageBar used={storage.bucketUsedBytes} quota={BUCKET_QUOTA_BYTES} />
                    <p className="mt-1 text-[9px] leading-relaxed text-[#495464]/50">
                      Media images live here; the database keeps only their metadata rows.
                    </p>
                  </div>

                  {/* 3. Counts (informational, no quota) */}
                  <div className="pt-2 border-t border-[#BBBFCA]/30 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <Layers className="w-3 h-3 text-[#495464]/60" />
                        Gallery Image Links:
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.productImagesCount}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#495464]/70 flex items-center gap-1.5">
                        <Database className="w-3 h-3 text-[#495464]/60" />
                        Products / Orders:
                      </span>
                      <span className="font-mono font-semibold text-[#495464]">
                        {storage.productsCount} / {storage.ordersCount}
                      </span>
                    </div>
                  </div>
                </div>

                {/* DB Reset — opens a centered confirmation modal (same
                    style as the delete-confirmation popups). Wipes ALL data
                    + every bucket image; user accounts are kept. */}
                <div className="pt-2 border-t border-[#BBBFCA]/40 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-semibold text-[#495464]/80">
                    <Trash2 className="w-3 h-3 text-[#495464]/60" />
                    Reset Database
                  </div>
                  <p className="text-[10px] leading-relaxed text-[#495464]/55">
                    Deletes ALL data and every image in the storage bucket.
                    User accounts are kept; settings restore to defaults.
                  </p>
                  {resetStep === "done" ? (
                    <p className="text-[10px] font-medium text-emerald-700/90">
                      Reset complete — all data and bucket images wiped; user
                      accounts kept.
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setResetError(null);
                        setResetStep("arming");
                        setShowDetails(false);
                      }}
                      className="px-2 py-1.5 text-[10px] uppercase tracking-wider font-semibold border border-[#8B2C2C]/50 text-[#8B2C2C] hover:bg-[#8B2C2C]/5 transition-colors"
                    >
                      Reset DB
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── DB Reset confirmation modal (centered popup, like delete dialogs) ── */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#363E4B]/70 backdrop-blur-xs animate-fadeIn"
            onClick={resetStep === "running" ? undefined : closeResetModal}
          />
          <div className="relative w-full max-w-md bg-[#F4F4F2] text-[#495464] border border-[#BBBFCA]/60 shadow-2xl p-6 sm:p-8 z-10 animate-scaleUp">
            <button
              type="button"
              onClick={closeResetModal}
              disabled={resetStep === "running"}
              className="absolute right-4 top-4 p-1.5 text-[#495464]/60 hover:text-[#495464] hover:bg-[#E8E8E8] rounded-xs transition-colors disabled:opacity-40"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5 mb-4 pr-6">
              <div className="w-9 h-9 rounded-full bg-[#E8E8E8] border border-[#BBBFCA]/60 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4 text-[#8B2C2C]" />
              </div>
              <div>
                <h3 className="font-serif text-lg sm:text-xl font-medium tracking-tight leading-snug">
                  Reset Database
                </h3>
                <p className="text-[10px] uppercase tracking-widest text-[#495464]/60 mt-0.5">
                  SHOPY Atelier Action Confirmation
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#495464]/85 mb-4">
              This permanently deletes ALL data (products, orders, reviews…)
              and every image in the storage bucket. User accounts are kept
              and settings restore to defaults. There is no undo.
            </p>

            {resetStep === "error" && resetError && (
              <div className="mb-4 p-3 bg-red-50/80 border border-red-200 text-red-900 text-xs rounded-xs">
                <span className="font-semibold block mb-0.5">Reset failed</span>
                {resetError}
              </div>
            )}

            {resetStep === "running" ? (
              <div className="flex items-center gap-2.5 py-4 text-xs text-[#495464]/70">
                <Loader2 className="w-4 h-4 animate-spin" />
                Resetting — wiping database, bucket and caches…
              </div>
            ) : wipePwSet === false ? (
              /* First-time admin: set the wipe password here first. */
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#495464]/60">
                  No DB-wipe password yet. Set one now (8+ characters) — it
                  will be needed to confirm the wipe.
                </p>
                <input
                  type="password"
                  value={newWipePw}
                  onChange={(e) => setNewWipePw(e.target.value)}
                  placeholder="New wipe password"
                  autoFocus
                  className="w-full h-10 bg-[#E8E8E8] border border-[#BBBFCA] px-3 text-xs focus:outline-none focus:border-[#495464]"
                />
                <input
                  type="password"
                  value={newWipePw2}
                  onChange={(e) => setNewWipePw2(e.target.value)}
                  placeholder="Repeat it"
                  className="w-full h-10 bg-[#E8E8E8] border border-[#BBBFCA] px-3 text-xs focus:outline-none focus:border-[#495464]"
                />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2 border-t border-[#BBBFCA]/40">
                  <button
                    type="button"
                    onClick={closeResetModal}
                    className="w-full sm:w-auto h-10 px-5 text-xs uppercase tracking-wider font-semibold border border-[#BBBFCA] hover:bg-[#E8E8E8] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSetWipePassword();
                      // On success, handleSetWipePassword flips to "arming";
                      // the password fields below then take over the prompt.
                    }}
                    disabled={newWipePw.length < 8 || newWipePw !== newWipePw2}
                    className="w-full sm:w-auto h-10 px-6 text-xs uppercase tracking-wider font-semibold bg-[#495464] text-[#F4F4F2] hover:bg-[#363E4B] transition-colors disabled:opacity-40"
                  >
                    Set Password
                  </button>
                </div>
              </div>
            ) : (
              /* Wipe password exists: enter it. Wrong entry logs the admin
                 out automatically (server returns WIPE_PASSWORD_WRONG). */
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#495464]/60">
                  Enter your <span className="font-semibold text-[#495464]">DB-wipe password</span>.
                  A wrong entry logs you out of admin.
                </p>
                <input
                  type="password"
                  value={wipePassword}
                  onChange={(e) => setWipePassword(e.target.value)}
                  placeholder="Wipe password"
                  autoFocus
                  className="w-full h-10 bg-[#E8E8E8] border border-[#8B2C2C]/50 px-3 text-xs focus:outline-none focus:border-[#8B2C2C]"
                />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2 border-t border-[#BBBFCA]/40">
                  <button
                    type="button"
                    onClick={closeResetModal}
                    className="w-full sm:w-auto h-10 px-5 text-xs uppercase tracking-wider font-semibold border border-[#BBBFCA] hover:bg-[#E8E8E8] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetDb()}
                    disabled={!wipePassword}
                    className="w-full sm:w-auto h-10 px-6 text-xs uppercase tracking-wider font-semibold bg-[#8B2C2C] text-[#F4F4F2] hover:bg-[#7A2525] transition-colors disabled:opacity-40"
                  >
                    {resetStep === "error" ? "Try Again" : "Confirm — Wipe Everything"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
