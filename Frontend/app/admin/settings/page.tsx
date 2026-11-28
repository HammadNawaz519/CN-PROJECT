"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Settings, Save, Loader2, CheckCircle2, ShieldCheck, KeyRound, Mail } from "lucide-react";
import AdminHeader from "@/components/admin/AdminHeader";
import { useToast } from "@/context/ToastContext";

function formatWhatsAppInput(value: unknown): string {
  const raw = String(value || "").trim();
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("92") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return raw;
}

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState({
    storeName: "SHOPY Atelier",
    supportEmail: "shopy.support@gmail.com",
    currency: "PKR",
    currencySymbol: "Rs.",
    freeShippingThreshold: 0,
    flatShippingRate: 0,
    inventoryAlertThreshold: 5,
    orderNotifications: true,
    codEnabled: true,
    bankTransferEnabled: true,
    bankAccountHolder: "SHOPY Retail Private Limited",
    bankAccountTitle: "SHOPY Main Operations",
    bankName: "Meezan Bank Limited",
    bankAccountNumber: "01020304050607",
    bankIban: "PK12MEZN0001020304050607",
    bankRaastId: "03001234567",
    bankPaymentContact: "+92 300 1234567",
    bankPaymentInstructions: "Please transfer the exact total order amount to the bank account above and share screenshot on WhatsApp with your Order ID for instant payment verification.",
    bankTransferProofEmail: "",
    whatsappSupportNumber: "",
  });

  useEffect(() => {
    async function fetchSettings() {
      try {
        const res = await fetch("/api/admin/settings");
        if (res.ok) {
          const json = await res.json();
          if (json.settings) {
            setSettings({
              ...json.settings,
              whatsappSupportNumber: formatWhatsAppInput(json.settings.whatsappSupportNumber),
            });
          }
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.settings) {
          setSettings({
            ...data.settings,
            whatsappSupportNumber: formatWhatsAppInput(data.settings.whatsappSupportNumber),
          });
        }
        showToast("Store operations & payment settings updated.", "success");
      } else {
        showToast(data.error || "Failed to update settings.", "error");
      }
    } catch {
      showToast("Network error saving settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  // ── DB wipe password (independent of the store-settings form above) ──
  const [wipeSet, setWipeSet] = useState<boolean | null>(null);
  const [wipeBusy, setWipeBusy] = useState(false);
  // Change flow: current → new (+confirm).
  const [curWipe, setCurWipe] = useState("");
  const [newWipe, setNewWipe] = useState("");
  const [newWipe2, setNewWipe2] = useState("");
  // Forgot flow: request code → enter code + new password.
  const [forgotSent, setForgotSent] = useState(false);
  const [otp, setOtp] = useState("");

  useEffect(() => {
    fetch("/api/admin/security/wipe-password")
      .then((r) => r.json())
      .then((d) => setWipeSet(Boolean(d?.set)))
      .catch(() => setWipeSet(null));
  }, []);

  const changeWipePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newWipe.length < 8 || newWipe !== newWipe2) {
      showToast("New wipe password must be 8+ characters and match its repeat.", "error");
      return;
    }
    setWipeBusy(true);
    try {
      const res = await fetch("/api/admin/security/wipe-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: wipeSet ? curWipe : "", newPassword: newWipe }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast("DB-wipe password updated.", "success");
        setCurWipe(""); setNewWipe(""); setNewWipe2("");
      } else {
        showToast(data.error || "Could not update wipe password.", "error");
      }
    } catch {
      showToast("Network error updating wipe password.", "error");
    } finally {
      setWipeBusy(false);
    }
  };

  const requestWipeCode = async () => {
    setWipeBusy(true);
    try {
      const res = await fetch("/api/admin/security/wipe-password/forgot", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setForgotSent(true);
        showToast("Recovery code sent to your email (valid 10 min).", "success");
      } else {
        showToast(data.error || "Could not send a recovery code.", "error");
      }
    } catch {
      showToast("Network error sending recovery code.", "error");
    } finally {
      setWipeBusy(false);
    }
  };

  const completeWipeRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp) || newWipe.length < 8 || newWipe !== newWipe2) {
      showToast("Enter the 6-digit code and matching new passwords (8+ chars).", "error");
      return;
    }
    setWipeBusy(true);
    try {
      const res = await fetch("/api/admin/security/wipe-password/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp, newPassword: newWipe }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast("DB-wipe password reset.", "success");
        setWipeSet(true);
        setOtp(""); setNewWipe(""); setNewWipe2(""); setForgotSent(false);
      } else {
        showToast(data.error || "Recovery code not accepted.", "error");
      }
    } catch {
      showToast("Network error completing recovery.", "error");
    } finally {
      setWipeBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col">
        <AdminHeader
          title="Store Settings"
          subtitle="Operational Defaults, Fulfillment Rules & Notifications"
        />
        <div className="flex-1 flex items-center justify-center py-32">
          <Loader2 className="w-8 h-8 animate-spin text-[#495464]" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <AdminHeader
        title="Store Settings"
        subtitle="Operational Defaults, Payment Details & Fulfillment Rules"
      />

      <main className="flex-1 p-6 lg:p-10 max-w-[1000px] w-full mx-auto space-y-8">
        <form onSubmit={handleSubmit} className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-8">
          {/* Section 1: Store Operations */}
          <div>
            <div className="border-b border-[#BBBFCA]/30 pb-4 mb-6">
              <h2 className="font-serif text-xl font-medium text-[#495464]">Store Configuration</h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                These settings govern server-side shipping, thresholds, and currency formatting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  WhatsApp Support Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0300 1234567"
                  value={settings.whatsappSupportNumber || ""}
                  onChange={(e) => setSettings({ ...settings, whatsappSupportNumber: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-mono text-[#495464]"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1">Enter the Pakistani mobile number without +92. Example: 0300 1234567.</p>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Store Front Name
                </label>
                <input
                  type="text"
                  required
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Support Email Address
                </label>
                <input
                  type="email"
                  required
                  value={settings.supportEmail}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Base Currency Code
                </label>
                <input
                  type="text"
                  required
                  value={settings.currency}
                  onChange={(e) => setSettings({ ...settings, currency: e.target.value.toUpperCase() })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 uppercase"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Currency Symbol
                </label>
                <input
                  type="text"
                  required
                  value={settings.currencySymbol}
                  onChange={(e) => setSettings({ ...settings, currencySymbol: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Complimentary Shipping Threshold (PKR)
                </label>
                <input
                  type="number"
                  required
                  value={settings.freeShippingThreshold}
                  onChange={(e) => setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1">Orders above this receive free delivery.</p>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Standard Shipping Fee (PKR)
                </label>
                <input
                  type="number"
                  required
                  value={settings.flatShippingRate}
                  onChange={(e) => setSettings({ ...settings, flatShippingRate: Number(e.target.value) })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1">Flat rate for orders below threshold.</p>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Low-Stock Threshold Alert (Units)
                </label>
                <input
                  type="number"
                  required
                  value={settings.inventoryAlertThreshold}
                  onChange={(e) => setSettings({ ...settings, inventoryAlertThreshold: Number(e.target.value) })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Active Payment Methods */}
          <div className="pt-6 border-t border-[#BBBFCA]/40">
            <div className="border-b border-[#BBBFCA]/30 pb-4 mb-6">
              <h2 className="font-serif text-xl font-medium text-[#495464]">Payment Methods</h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                Enable or disable customer-facing payment gateways at checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <label className="flex items-start gap-3 p-4 bg-[#E8E8E8] border border-[#BBBFCA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.codEnabled ?? true}
                  onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                  className="mt-1 accent-[#495464]"
                />
                <div>
                  <span className="font-semibold uppercase tracking-wider text-[#495464] block">
                    Cash on Delivery (COD)
                  </span>
                  <span className="text-[10px] text-[#495464]/70 block mt-0.5">
                    Allow customers to pay in cash upon physical parcel delivery.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-[#E8E8E8] border border-[#BBBFCA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.bankTransferEnabled ?? true}
                  onChange={(e) => setSettings({ ...settings, bankTransferEnabled: e.target.checked })}
                  className="mt-1 accent-[#495464]"
                />
                <div>
                  <span className="font-semibold uppercase tracking-wider text-[#495464] block">
                    Bank Transfer / Raast
                  </span>
                  <span className="text-[10px] text-[#495464]/70 block mt-0.5">
                    Allow direct bank transfers and instant Raast payments.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Section 3: Online Banking & Bank Transfer Details */}
          <div className="pt-6 border-t border-[#BBBFCA]/40">
            <div className="border-b border-[#BBBFCA]/30 pb-4 mb-6">
              <h2 className="font-serif text-xl font-medium text-[#495464]">Bank Transfer / Raast Details</h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                These details are shown to customers when selecting &ldquo;Bank Transfer / Raast&rdquo; at checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SHOPY Retail Private Limited"
                  value={settings.bankAccountHolder || ""}
                  onChange={(e) => setSettings({ ...settings, bankAccountHolder: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-medium text-[#495464]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Account Title / Operations
                </label>
                <input
                  type="text"
                  placeholder="e.g. SHOPY Main Operations"
                  value={settings.bankAccountTitle || ""}
                  onChange={(e) => setSettings({ ...settings, bankAccountTitle: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-medium text-[#495464]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Bank Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meezan Bank Limited / HBL / Standard Chartered"
                  value={settings.bankName || ""}
                  onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-medium text-[#495464]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Account Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 01020304050607"
                  value={settings.bankAccountNumber || ""}
                  onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-mono text-[#495464]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  IBAN Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PK12MEZN0001020304050607"
                  value={settings.bankIban || ""}
                  onChange={(e) => setSettings({ ...settings, bankIban: e.target.value.toUpperCase() })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-mono uppercase text-[#495464]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Raast ID / Mobile Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. 03001234567"
                  value={settings.bankRaastId || ""}
                  onChange={(e) => setSettings({ ...settings, bankRaastId: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-mono text-[#495464]"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1">For instant Raast P2M/P2P transfers.</p>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Payment Verification Contact (WhatsApp / Phone) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. +92 300 1234567"
                  value={settings.bankPaymentContact || ""}
                  onChange={(e) => setSettings({ ...settings, bankPaymentContact: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-[#495464]"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1">Contact where clients send payment transfer screenshots.</p>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Payment Instructions &amp; Transfer Notice
                </label>
                <textarea
                  rows={3}
                  placeholder="Instructions displayed to customer when placing a Bank Transfer / Raast order..."
                  value={settings.bankPaymentInstructions || ""}
                  onChange={(e) => setSettings({ ...settings, bankPaymentInstructions: e.target.value })}
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-3 text-xs text-[#495464]"
                />
              </div>
            </div>
          </div>

          {/* Section 3b: Bank Transfer Payment-Proof Notification */}
          <div className="pt-6 border-t border-[#BBBFCA]/40">
            <div className="border-b border-[#BBBFCA]/30 pb-4 mb-6">
              <h2 className="font-serif text-xl font-medium text-[#495464]">
                Bank Transfer Payment Notification Email
              </h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                Where customers&apos; payment-proof screenshots (Bank Transfer / Raast) are emailed to you.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                  Bank Transfer Payment Notification Email
                </label>
                <input
                  type="email"
                  value={settings.bankTransferProofEmail || ""}
                  onChange={(e) => setSettings({ ...settings, bankTransferProofEmail: e.target.value })}
                  placeholder="e.g. payments@shopyatelier.com"
                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 font-medium text-[#495464]"
                />
                <p className="text-[10px] text-[#495464]/60 mt-1.5 leading-relaxed">
                  When a customer uploads a Bank Transfer / Raast payment screenshot, it is attached to an
                  email sent to this address for your manual verification. Leave empty to disable
                  notifications — proofs will still be recorded on the order (pending verification), but
                  you will not be emailed. This is the single source of truth; no recipient is ever
                  hardcoded in the application.
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: pointer to the dedicated Blocked panel (side menu) */}
          <div className="pt-6 border-t border-[#BBBFCA]/40">
            <div className="border-b border-[#BBBFCA]/30 pb-4 mb-5">
              <h2 className="font-serif text-xl font-medium text-[#495464]">Blocked Users (COD)</h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                The Cash-on-Delivery blocklist is managed from its own panel.
              </p>
            </div>
            <Link
              href="/admin/blocked-users"
              className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-5 py-2.5 text-[10px] uppercase tracking-widest font-semibold hover:bg-[#363E4B] transition-colors"
            >
              Open Blocked Panel
            </Link>
          </div>

          <div className="pt-6 border-t border-[#BBBFCA]/30 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-6 py-3 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Saving Changes..." : "Save Store Configuration"}</span>
            </button>
          </div>
        </form>

        {/* DB Wipe Password — the credential that authorizes a full reset */}
        <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs">
          <div className="border-b border-[#BBBFCA]/30 pb-4 mb-6">
            <h2 className="font-serif text-xl font-medium text-[#495464] flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#495464]/70" />
              Database Wipe Password
            </h2>
            <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
              Separate from your login password. Required to reset the database; a wrong
              entry logs you out of admin.
            </p>
          </div>

          {wipeSet === false ? (
            /* No wipe password yet — set one now. */
            <div className="max-w-md">
              <p className="text-xs text-[#495464]/70 mb-4">
                You haven't set a database-wipe password yet. Set one now (8+ characters).
              </p>
              <form onSubmit={changeWipePassword} className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">New Wipe Password</label>
                  <input type="password" required minLength={8} value={newWipe}
                    onChange={(e) => setNewWipe(e.target.value)}
                    className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">Repeat It</label>
                  <input type="password" required minLength={8} value={newWipe2}
                    onChange={(e) => setNewWipe2(e.target.value)}
                    className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                </div>
                <button type="submit" disabled={wipeBusy || newWipe.length < 8 || newWipe !== newWipe2}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#495464] text-[#F4F4F2] text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-40">
                  {wipeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  Set Wipe Password
                </button>
              </form>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Change: current → new */}
              <div>
                <h3 className="text-[11px] uppercase tracking-widest text-[#495464]/70 font-semibold mb-3 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Change Password
                </h3>
                <form onSubmit={changeWipePassword} className="space-y-4 max-w-sm">
                  <div>
                    <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">Current Wipe Password</label>
                    <input type="password" required value={curWipe}
                      onChange={(e) => setCurWipe(e.target.value)}
                      className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">New Wipe Password</label>
                    <input type="password" required minLength={8} value={newWipe}
                      onChange={(e) => setNewWipe(e.target.value)}
                      className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">Repeat New</label>
                    <input type="password" required minLength={8} value={newWipe2}
                      onChange={(e) => setNewWipe2(e.target.value)}
                      className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                  </div>
                  <button type="submit" disabled={wipeBusy || !curWipe || newWipe.length < 8 || newWipe !== newWipe2}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#495464] text-[#F4F4F2] text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-40">
                    {wipeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Update Wipe Password
                  </button>
                </form>
              </div>

              {/* Forgot: emailed recovery code */}
              <div>
                <h3 className="text-[11px] uppercase tracking-widest text-[#495464]/70 font-semibold mb-3 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Forgot It?
                </h3>
                {!forgotSent ? (
                  <div className="space-y-3 max-w-sm">
                    <p className="text-xs text-[#495464]/70">
                      We'll email a one-time 6-digit code to your account address to reset
                      this password.
                    </p>
                    <button onClick={requestWipeCode} disabled={wipeBusy}
                      className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#495464] text-[#495464] text-xs uppercase tracking-widest font-medium hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors disabled:opacity-40">
                      {wipeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                      Email Me a Code
                    </button>
                  </div>
                ) : (
                  <form onSubmit={completeWipeRecovery} className="space-y-4 max-w-sm">
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">6-Digit Code</label>
                      <input inputMode="numeric" pattern="\d{6}" required value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs font-mono tracking-widest" placeholder="000000" />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">New Wipe Password</label>
                      <input type="password" required minLength={8} value={newWipe}
                        onChange={(e) => setNewWipe(e.target.value)}
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">Repeat New</label>
                      <input type="password" required minLength={8} value={newWipe2}
                        onChange={(e) => setNewWipe2(e.target.value)}
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] px-3 py-2.5 text-xs" />
                    </div>
                    <button type="submit" disabled={wipeBusy || otp.length !== 6 || newWipe.length < 8 || newWipe !== newWipe2}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#495464] text-[#F4F4F2] text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-40">
                      {wipeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      Reset Wipe Password
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
