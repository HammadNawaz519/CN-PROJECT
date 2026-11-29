"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Lock, ArrowRight, Loader2, CheckCircle2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiUrl } from "@/lib/client/api";

export default function ChangePasswordPage() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    document.title = "Change Password | SHOPY";
  }, []);

  const hasUpperCase = /[A-Z]/.test(newPassword);
  const hasLowerCase = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasLength = newPassword.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!user) {
      setErrorMessage("Please sign in to update your password.");
      showToast("Please sign in to update your password.", "error");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("New passwords do not match.");
      showToast("New passwords do not match.", "error");
      return;
    }

    if (!hasUpperCase || !hasLowerCase || !hasNumber || !hasLength) {
      setErrorMessage("New password does not fulfill complexity requirements.");
      showToast("New password must be >= 8 chars with uppercase, lowercase, and a number.", "error");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(getApiUrl("/api/v1/auth/change-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
        credentials: "include",
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSuccess(true);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        showToast("Password updated successfully.", "success");
      } else {
        setErrorMessage(data.error || "Failed to update password.");
        showToast(data.error || "Failed to update password.", "error");
      }
    } catch {
      setErrorMessage("Network communication error. Please try again.");
      showToast("Network communication error. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pt-24 pb-20 bg-[#F4F4F2] text-[#495464] min-h-[85vh]">
      <div className="max-w-md w-full mx-auto px-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-[#E8E8E8] border border-[#BBBFCA]/50 mb-3">
            <ShieldCheck className="w-6 h-6 text-[#495464]" />
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#495464]">
            Security & Password
          </h1>
          <p className="text-xs text-[#495464]/70 tracking-wider uppercase mt-2">
            Update your account password with bcrypt authentication encryption.
          </p>
        </div>

        <div className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-8 shadow-sm space-y-6">
          {success ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 text-emerald-800 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto stroke-[1.5]" />
              <h3 className="font-medium text-sm">Password Updated Successfully</h3>
              <p className="text-xs text-emerald-700">
                Your new password has been hashed with bcrypt (cost factor 12) and stored securely.
              </p>
              <div className="pt-2">
                <Link
                  href="/account"
                  className="inline-block text-xs uppercase tracking-widest text-[#495464] font-medium underline"
                >
                  Return to Account
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs tracking-wide">
                  {errorMessage}
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                  Current Password *
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 pl-10 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    placeholder="Enter current password"
                  />
                  <Lock className="w-4 h-4 text-[#495464]/40 absolute left-3 top-3.5" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                  New Password *
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 pl-10 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    placeholder="Minimum 8 characters"
                  />
                  <Lock className="w-4 h-4 text-[#495464]/40 absolute left-3 top-3.5" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                  Confirm New Password *
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 pl-10 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    placeholder="Re-enter new password"
                  />
                  <Lock className="w-4 h-4 text-[#495464]/40 absolute left-3 top-3.5" />
                </div>
              </div>

              {/* Password Requirements Checklist */}
              <div className="p-3 bg-[#F4F4F2] border border-[#BBBFCA]/40 text-[11px] text-[#495464]/70 space-y-1">
                <p className="font-medium text-[#495464] mb-1">Password Requirements:</p>
                <div className="flex items-center gap-1.5">
                  <span className={hasLength ? "text-emerald-600 font-bold" : "text-gray-400"}>•</span>
                  <span>Minimum 8 characters</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={hasUpperCase ? "text-emerald-600 font-bold" : "text-gray-400"}>•</span>
                  <span>At least one uppercase letter (A-Z)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={hasLowerCase ? "text-emerald-600 font-bold" : "text-gray-400"}>•</span>
                  <span>At least one lowercase letter (a-z)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={hasNumber ? "text-emerald-600 font-bold" : "text-gray-400"}>•</span>
                  <span>At least one numeric digit (0-9)</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#495464] text-white py-3 px-6 text-xs uppercase tracking-widest hover:bg-[#343d49] transition-colors flex items-center justify-center gap-2 font-medium disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Credentials...</span>
                  </>
                ) : (
                  <>
                    <span>Change Password</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#BBBFCA]/30 text-center">
            <Link
              href="/account"
              className="text-xs text-[#495464]/70 hover:text-[#495464] tracking-wide"
            >
              ← Back to Client Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
