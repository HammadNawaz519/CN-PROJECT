"use client";

import React, { useState, useEffect } from "react";
import { ArrowRight, Loader2, CheckCircle2, Shield, Lock, MessageSquare } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { getApiUrl } from "@/lib/client/api";

interface InquiryRecord {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  phone_masked?: string;
  phone?: string;
  status: string;
  created_at: string;
}

export default function ContactPage() {
  const { showToast } = useToast();
  const CONTACT_STORAGE_KEY = "shopy_contact_form_v1";

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    document.title = "Client Concierge & Inquiries | SHOPY";
    try {
      const saved = localStorage.getItem(CONTACT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setFormData((prev) => ({ ...prev, ...parsed }));
      }
    } catch {}
    loadInquiries();
  }, []);

  const loadInquiries = async () => {
    setLoadingList(true);
    try {
      const res = await fetch(getApiUrl("/api/v1/inquiries"), { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data.inquiries) {
          setInquiries(data.inquiries);
        }
      }
    } catch {
      // Unauthenticated users won't see admin list; handled gracefully
    } finally {
      setLoadingList(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch(getApiUrl("/api/v1/inquiries"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
        credentials: "include",
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSubmitted(true);
        try { localStorage.removeItem(CONTACT_STORAGE_KEY); } catch {}
        showToast(data.message || "Message transmitted. Phone securely encrypted at rest.", "success");
        loadInquiries();
      } else {
        showToast(data.error || "Failed to deliver message.", "error");
      }
    } catch {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pt-20 pb-20 bg-[#F4F4F2] text-[#495464]">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
        {/* Header */}
        <div className="text-center py-16 border-b border-[#BBBFCA]/30 mb-16">
          <span className="text-xs uppercase tracking-widest text-[#495464]/60 block mb-2 font-medium">
            CLIENT CONCIERGE
          </span>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#495464]">
            Contact & Consultation
          </h1>
          <p className="text-xs text-[#495464]/70 tracking-wider uppercase mt-3">
            Our atelier client care is available Monday through Saturday, 10:00 AM – 7:00 PM PKT.
          </p>
        </div>

        <div className="max-w-3xl mx-auto space-y-16">
          {/* Contact Form (Part 1 Requirement: Form of >= 3 fields + AES-256-GCM encryption) */}
          <div>
            {submitted ? (
              <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-12 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-10 h-10 text-[#495464] mx-auto stroke-[1.5]" />
                <h3 className="font-serif text-2xl font-medium text-[#495464]">
                  Inquiry Transmitted Securely
                </h3>
                <p className="text-xs text-[#495464]/80 tracking-wider uppercase max-w-sm mx-auto">
                  Your inquiry has been stored. Sensitive contact details have been encrypted with AES-256-GCM before database insertion.
                </p>
                <div className="pt-4">
                  <button
                    onClick={() => {
                      setSubmitted(false);
                      setFormData({ name: "", email: "", phone: "", subject: "", message: "" });
                    }}
                    className="text-xs uppercase tracking-widest text-[#495464] underline font-medium"
                  >
                    Submit Another Inquiry
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-8 space-y-6 shadow-sm"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-[#BBBFCA]/30 text-xs text-[#495464]/80">
                  <Lock className="w-4 h-4 text-[#495464]" />
                  <span className="font-medium uppercase tracking-wider text-[11px]">
                    Encrypted Concierge Transmission (AES-256-GCM at rest)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => {
                        const updated = { ...formData, name: e.target.value };
                        setFormData(updated);
                        try { localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(updated)); } catch {}
                      }}
                      className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => {
                        const updated = { ...formData, email: e.target.value };
                        setFormData(updated);
                        try { localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(updated)); } catch {}
                      }}
                      className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                      Contact Phone * (AES-256-GCM Encrypted)
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="+92 300 1234567"
                      value={formData.phone}
                      onChange={(e) => {
                        const updated = { ...formData, phone: e.target.value };
                        setFormData(updated);
                        try { localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(updated)); } catch {}
                      }}
                      className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                      Subject *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Sizing inquiry, order tracking, bespoke styling..."
                      value={formData.subject}
                      onChange={(e) => {
                        const updated = { ...formData, subject: e.target.value };
                        setFormData(updated);
                        try { localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(updated)); } catch {}
                      }}
                      className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-widest text-[#495464] mb-1 font-medium">
                    Inquiry Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="How may our concierge assist you?"
                    value={formData.message}
                    onChange={(e) => {
                      const updated = { ...formData, message: e.target.value };
                      setFormData(updated);
                      try { localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(updated)); } catch {}
                    }}
                    className="w-full bg-[#F4F4F2] border border-[#BBBFCA] px-4 py-3 text-xs text-[#495464] focus:outline-none focus:border-[#495464]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 bg-[#495464] text-[#F4F4F2] py-4 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors shadow-md disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Transmit Encrypted Inquiry</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Stored Records List (Part 1 Requirement: Form with >= 3 fields + list of stored records) */}
          <div className="bg-[#E8E8E8]/30 border border-[#BBBFCA]/40 p-8 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#BBBFCA]/30">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#495464]" />
                <h3 className="font-serif text-lg font-medium text-[#495464]">
                  Stored Concierge Inquiries
                </h3>
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/60">
                Live Records List
              </span>
            </div>

            {loadingList ? (
              <div className="py-8 text-center text-xs text-[#495464]/60 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading concierge records...</span>
              </div>
            ) : inquiries.length > 0 ? (
              <div className="divide-y divide-[#BBBFCA]/30">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="py-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#495464]">{inq.name} ({inq.email})</span>
                      <span className="text-[10px] uppercase px-2 py-0.5 bg-[#BBBFCA]/30 text-[#495464]">
                        {inq.status}
                      </span>
                    </div>
                    <p className="text-xs font-serif text-[#495464] font-medium">{inq.subject}</p>
                    <p className="text-xs text-[#495464]/70">{inq.message}</p>
                    <div className="flex items-center gap-3 pt-1 text-[11px] text-[#495464]/60">
                      <span>Phone (Decrypted): <strong>{inq.phone || inq.phone_masked}</strong></span>
                      <span>•</span>
                      <span>Recorded: {new Date(inq.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-[#495464]/70">
                <p>No public inquiries shown or administrator sign-in required to inspect decrypted phone records.</p>
                <p className="text-[11px] text-[#495464]/50 mt-1">
                  (Demonstration data: Submit an inquiry above to record a new entry in PostgreSQL).
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
