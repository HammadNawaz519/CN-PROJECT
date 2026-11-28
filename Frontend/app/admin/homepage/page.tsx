"use client";

import React, { useEffect, useState, useRef } from "react";
import {
  Save,
  Upload,
  Loader2,
  Sliders,
  Type,
  Image as ImageIcon,
  Monitor,
  Smartphone,
  Palette,
  Check,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Trash2,
  Star,
} from "lucide-react";
import AdminHeader from "@/components/admin/AdminHeader";
import { useToast } from "@/context/ToastContext";

export interface HeroImageEntry {
  url: string;
  alt?: string;
}

interface HomepageConfig {
  id: string;
  // ── Minimal hero layout (admin-managed; persisted via the hero-carousel
  //    schema — scripts/migrate-hero-carousel.mjs) ──
  heroCollectionLabel?: string; // Eyebrow / collection label
  heroHeadlineLine1?: string; // Editable first heading line
  heroHeadlineLine2?: string; // Editable heading continuation
  heroDescription?: string; // Short description under the heading
  heroPrimaryBtnText?: string;
  heroPrimaryBtnLink?: string;
  heroSecondaryBtnText?: string;
  heroSecondaryBtnLink?: string;
  heroImages?: HeroImageEntry[]; // Ordered carousel images { url, alt }
  heroDefaultImage?: number; // Index of the image shown by default
  heroShowButtons?: boolean;
  heroShowCarousel?: boolean;
  heroShowCounter?: boolean;
  // ── Legacy fields (kept for backward compatibility; heroImage is the
  //    single-image fallback when no carousel images are set) ──
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
  heroCtaText: string;
  heroCtaLink: string;
  featuredTitle: string;
  featuredSubtitle: string;
  editorialTag: string;
  editorialTitle: string;
  editorialQuote: string;
  editorialImage1: string;
  editorialImage2: string;
  newsletterTitle: string;
  newsletterSubtitle: string;
  heroTextColor?: string;
  heroImageFit?: "cover" | "contain" | "fill";
  heroImagePosition?: string;
  heroMobileImage?: string;
  collectionsTitle?: string;
}

const COLOR_PRESETS = [
  { name: "Pure White", value: "#FFFFFF" },
  { name: "Atelier Cream", value: "#F4F4F2" },
  { name: "Fog Grey", value: "#BBBFCA" },
  { name: "Midnight Black", value: "#181A1D" },
  { name: "Atelier Slate", value: "#495464" },
  { name: "Luxury Gold", value: "#D4AF37" },
  { name: "Warm Amber", value: "#E0A96D" },
];

/** Minimal on/off switch for the hero feature toggles (slate-on, cream-off). */
function HeroToggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 py-2 cursor-pointer select-none">
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-[#495464]">{label}</span>
        <span className="block text-[9px] text-[#495464]/60">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors cursor-pointer ${
          checked ? "bg-[#495464]" : "bg-[#BBBFCA]/60"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );
}

export default function AdminHomepagePage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileFileInputRef = useRef<HTMLInputElement>(null);
  const editorialImageInputRef = useRef<HTMLInputElement>(null);

  const [config, setConfig] = useState<HomepageConfig>({
    id: "home_default",
    // Minimal hero layout
    heroCollectionLabel: "",
    heroHeadlineLine1: "The",
    heroHeadlineLine2: "Praeludium Chronograph",
    heroDescription: "",
    heroPrimaryBtnText: "See Collection",
    heroPrimaryBtnLink: "/products",
    heroSecondaryBtnText: "Explore",
    heroSecondaryBtnLink: "/collections",
    heroImages: [],
    heroDefaultImage: 0,
    heroShowButtons: true,
    heroShowCarousel: true,
    heroShowCounter: true,
    // Legacy full-bleed hero (fallback image source)
    heroTitle: "ARCHITECTURAL ELEGANCE",
    heroSubtitle: "EDITION 01 • AUTUMN / WINTER 2026",
    heroImage: "/hero-beige-male.jpg",
    heroCtaText: "Explore Collection",
    heroCtaLink: "/products",
    featuredTitle: "Featured Essentials",
    featuredSubtitle: "SELECTION OF THE SEASON",
    editorialTag: "EDITORIAL CAMPAIGN",
    editorialTitle: "Permanence in Form & Texture",
    editorialQuote: "We reject the cycle of seasonal excess. Each silhouette is engineered with tactile permanence, heavyweight organic knits, and architectural draping.",
    editorialImage1: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=80&w=1000",
    editorialImage2: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=1000",
    newsletterTitle: "Join The Maison Gazette",
    newsletterSubtitle: "Receive private vernissage previews, seasonal lookbooks, and invitation-only atelier dispatches.",
    heroTextColor: "#FFFFFF",
    heroImageFit: "cover",
    heroImagePosition: "center",
    heroMobileImage: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Persistent last-save failure (shown as a banner so a failed publish can't
  // silently go unnoticed — e.g. the hero fields not persisting).
  const [saveError, setSaveError] = useState<string | null>(null);
  const [quoteTopic, setQuoteTopic] = useState("");
  const [generatingQuote, setGeneratingQuote] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/homepage");
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setConfig({
            ...data.config,
            // Minimal hero layout — keep the defaults when the hero-carousel
            // schema isn't migrated yet (fields simply absent from the row).
            heroCollectionLabel: data.config.heroCollectionLabel ?? "",
            heroHeadlineLine1: data.config.heroHeadlineLine1 ?? "The",
            heroHeadlineLine2: data.config.heroHeadlineLine2 ?? "Praeludium Chronograph",
            heroDescription: data.config.heroDescription ?? "",
            heroPrimaryBtnText: data.config.heroPrimaryBtnText ?? "See Collection",
            heroPrimaryBtnLink: data.config.heroPrimaryBtnLink ?? "/products",
            heroSecondaryBtnText: data.config.heroSecondaryBtnText ?? "Explore",
            heroSecondaryBtnLink: data.config.heroSecondaryBtnLink ?? "/collections",
            heroImages: Array.isArray(data.config.heroImages) ? data.config.heroImages : [],
            heroDefaultImage:
              typeof data.config.heroDefaultImage === "number" ? data.config.heroDefaultImage : 0,
            heroShowButtons: data.config.heroShowButtons ?? true,
            heroShowCarousel: data.config.heroShowCarousel ?? true,
            heroShowCounter: data.config.heroShowCounter ?? true,
            heroTextColor: data.config.heroTextColor || "#FFFFFF",
            heroImageFit: data.config.heroImageFit || "cover",
            heroImagePosition: data.config.heroImagePosition || "center",
            heroMobileImage: data.config.heroMobileImage || "",
          });
        }
      }
    } catch {
      showToast("Failed to load homepage configuration.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  // Topic-based quote: type a keyword (e.g. "watches", "clothes") → the AI
  // pipeline writes a quote about that theme → it fills the read-only quote
  // field (the exact text the homepage will show once published).
  const handleGenerateQuote = async () => {
    const topic = quoteTopic.trim();
    if (!topic || generatingQuote) return;
    setGeneratingQuote(true);
    try {
      const res = await fetch("/api/admin/homepage/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.quote?.quote) {
        setConfig((prev) => ({ ...prev, editorialQuote: data.quote.quote }));
        showToast(`Quote for "${topic}" ready — press "Save & Publish" to show it on the homepage.`, "success");
      } else {
        showToast(data.error || "Failed to generate the quote.", "error");
      }
    } catch {
      showToast("Network error generating the quote.", "error");
    } finally {
      setGeneratingQuote(false);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "desktop" | "mobile" | "editorial"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (target === "desktop") setUploadingDesktop(true);
    else if (target === "mobile") setUploadingMobile(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const uploadUrl =
        target === "desktop"
          ? "/api/admin/upload?fit=hero"
          : target === "mobile"
            ? "/api/admin/upload?fit=hero-mobile"
            : "/api/admin/upload";
      const res = await fetch(uploadUrl, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.success && data.url) {
        if (target === "desktop") {
          setConfig((prev) => ({
            ...prev,
            heroImage: data.variants?.desktop || data.url,
            heroMobileImage: data.variants?.mobile || prev.heroMobileImage,
          }));
          showToast("Hero image optimized with an adjustable desktop frame and mobile crop.", "success");
        } else if (target === "mobile") {
          setConfig((prev) => ({ ...prev, heroMobileImage: data.url }));
          showToast("Mobile hero image uploaded and sharpened.", "success");
        } else {
          setConfig((prev) => ({ ...prev, editorialImage1: data.url }));
          showToast("Editorial section image uploaded and sharpened.", "success");
        }
      } else {
        showToast(data.error || "Image upload failed.", "error");
      }
    } catch {
      showToast("Network error uploading image.", "error");
    } finally {
      if (target === "desktop") setUploadingDesktop(false);
      else if (target === "mobile") setUploadingMobile(false);
    }
  };

  // ── Hero carousel image manager ──────────────────────────────────────────
  const heroImagesInputRef = useRef<HTMLInputElement>(null);
  const [uploadingHeroImages, setUploadingHeroImages] = useState(false);
  const [heroPreviewIndex, setHeroPreviewIndex] = useState(0);

  // Multi-file upload: each file goes through the existing admin upload
  // pipeline (Sharp → media store → /api/media/<id>) and is appended to the
  // ordered heroImages list. One endpoint, existing auth & storage.
  const handleHeroImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploadingHeroImages(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/admin/upload", { method: "POST", body: formData });
        const data = await res.json();
        if (res.ok && data.success && data.url) {
          setConfig((prev) => {
            const images = [...(prev.heroImages || []), { url: data.url, alt: "" }];
            return { ...prev, heroImages: images };
          });
        } else {
          showToast(data.error || "Image upload failed.", "error");
        }
      }
      showToast("Hero image(s) uploaded — order, alt text & default can be adjusted below.", "success");
    } catch {
      showToast("Network error uploading hero images.", "error");
    } finally {
      setUploadingHeroImages(false);
    }
  };

  const heroImages = config.heroImages || [];

  const moveHeroImage = (index: number, dir: -1 | 1) => {
    setConfig((prev) => {
      const arr = [...(prev.heroImages || [])];
      const target = index + dir;
      if (target < 0 || target >= arr.length) return prev;
      const [item] = arr.splice(index, 1);
      arr.splice(target, 0, item);
      // Keep the default-image marker pointing at the same picture.
      let d = prev.heroDefaultImage ?? 0;
      if (d === index) d = target;
      else if (d === target) d = index;
      return { ...prev, heroImages: arr, heroDefaultImage: d };
    });
  };

  const removeHeroImage = (index: number) => {
    setConfig((prev) => {
      const arr = (prev.heroImages || []).filter((_, i) => i !== index);
      let d = prev.heroDefaultImage ?? 0;
      if (d === index) d = 0;
      else if (d > index) d -= 1;
      d = Math.max(0, Math.min(d, Math.max(0, arr.length - 1)));
      return { ...prev, heroImages: arr, heroDefaultImage: d };
    });
  };

  const setHeroDefaultImage = (index: number) => {
    setConfig((prev) => ({ ...prev, heroDefaultImage: index }));
  };

  const updateHeroImageAlt = (index: number, alt: string) => {
    setConfig((prev) => {
      const arr = (prev.heroImages || []).map((img, i) => (i === index ? { ...img, alt } : img));
      return { ...prev, heroImages: arr };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (uploadingDesktop || uploadingMobile || uploadingHeroImages) {
      showToast("Please wait for image upload & optimization to complete.", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/homepage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setConfig(data.config);
        setSaveError(null);
        showToast("Homepage editorial & hero configuration published live.", "success");
      } else {
        const msg = data.error || "Failed to update homepage.";
        setSaveError(msg);
        showToast(msg, "error");
      }
    } catch {
      setSaveError("Network error — the save never reached the server. Nothing was published.");
      showToast("Network error saving homepage configuration.", "error");
    } finally {
      setSaving(false);
    }
  };

  // ── Minimal-layout live preview: mirrors the storefront hero's fallback
  //    chain (carousel images first, the legacy hero image otherwise). ──
  const previewImages: string[] =
    heroImages.length > 0
      ? heroImages.map((i) => i.url)
      : config.heroImage
        ? [config.heroImage]
        : ["/Main.png"];
  const safePreviewIndex = previewImages.length
    ? Math.min(Math.max(heroPreviewIndex, 0), previewImages.length - 1)
    : 0;
  const previewActive = previewImages[safePreviewIndex] || "/Main.png";
  const previewCanCycle = (config.heroShowCarousel ?? true) && previewImages.length > 1;

  const previewEyebrow =
    (config.heroCollectionLabel || "").trim() ||
    (config.heroSubtitle || "").trim() ||
    "Praeludium Collection";
  const previewLine1 = (config.heroHeadlineLine1 || "").trim() || "The";
  const previewLine2 = (config.heroHeadlineLine2 || "").trim() || "Praeludium Chronograph";
  const previewDesc =
    (config.heroDescription || "").trim() ||
    "The watch combines the typical sleek design of the Praeludium collection with the sportiness, robustness and functionality of a chronograph.";

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F2]">
      <AdminHeader
        title="Homepage & Campaign Management"
        subtitle="Control Hero Visuals, Framing, Colors, Storytelling & Newsletters"
      />

      <main className="flex-1 p-6 lg:p-10 max-w-[1720px] w-full mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#BBBFCA]/40 pb-6">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[#495464]">Customer Storefront Control</h2>
            <p className="text-xs text-[#495464]/60">
              Live configuration synchronized directly with PostgreSQL & Storefront Hero
            </p>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-6 py-2.5 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? "Publishing..." : "Save & Publish Live"}</span>
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-[#495464]" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-8">
            {/* Persistent banner if the last publish failed — the edits above
                are NOT live until this clears. */}
            {saveError && (
              <div className="border border-red-300 bg-red-50 text-red-800 p-4 text-xs leading-relaxed">
                <div className="font-semibold uppercase tracking-widest text-[10px] mb-1">
                  Last save failed — changes are not published
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-3">
                  <span className="flex-1">{saveError}</span>
                  <span className="mt-1 sm:mt-0 text-[10px] text-red-600">
                    Fix the issue, then press “Save &amp; Publish Live” again.
                  </span>
                </div>
              </div>
            )}

            {/* 1. Hero Campaign Section */}
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#BBBFCA]/30 gap-3">
                <div className="flex items-center gap-2.5">
                  <Sliders className="w-4 h-4 text-[#495464]" />
                  <h3 className="font-serif text-lg font-medium text-[#495464]">
                    1. Hero Section — Minimal Layout
                  </h3>
                </div>

                {/* Device Preview Toggle */}
                <div className="flex items-center bg-[#E8E8E8] border border-[#BBBFCA]/50 p-0.5 rounded-sm">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("desktop")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium tracking-wider uppercase transition-colors ${
                      previewDevice === "desktop"
                        ? "bg-[#495464] text-white shadow-xs"
                        : "text-[#495464]/70 hover:text-[#495464]"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Laptop / Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("mobile")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium tracking-wider uppercase transition-colors ${
                      previewDevice === "mobile"
                        ? "bg-[#495464] text-white shadow-xs"
                        : "text-[#495464]/70 hover:text-[#495464]"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile Phone</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left: Live preview of the new minimal hero (mirrors the
                    storefront component's exact fallback chain) */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] uppercase font-semibold text-[#495464]">
                      Hero Live Simulation ({previewDevice === "desktop" ? "Laptop 45/55" : "Mobile Stacked"})
                    </label>
                    <span className="text-[10px] text-[#495464]/60 font-mono">
                      {heroImages.length > 0 ? `${heroImages.length} carousel image${heroImages.length === 1 ? "" : "s"}` : "Falling back to legacy hero image"}
                    </span>
                  </div>

                  {/* Responsive Preview Box — the redesigned flat light hero */}
                  <div
                    className={`relative w-full bg-[#F4F4F2] border border-[#BBBFCA]/60 overflow-hidden shadow-sm mx-auto transition-all duration-300 ${
                      previewDevice === "desktop" ? "aspect-video" : "aspect-[9/16] max-w-[280px]"
                    }`}
                  >
                    <div
                      className={
                        previewDevice === "desktop"
                          ? "h-full grid grid-cols-[45fr_55fr] items-center gap-3 p-4"
                          : "h-full flex flex-col items-center justify-center gap-3 p-4"
                      }
                    >
                      {/* Mini left text column */}
                      <div className={previewDevice === "desktop" ? "min-w-0 space-y-1" : "w-full space-y-1 text-center"}>
                        <span className="block text-[7px] uppercase tracking-[0.25em] text-[#495464]/70 truncate">
                          {previewEyebrow}
                        </span>
                        <h4 className="font-inter leading-[1.1] tracking-tight text-[#495464] text-[15px]">
                          {previewLine1.split(/\s+/).filter(Boolean).map((word, i) => (
                            <span key={`preview-line1-${i}`} className="block font-bold">
                              {word}
                            </span>
                          ))}
                          {previewLine2.split(/\s+/).filter(Boolean).map((word, i) => (
                            <span key={i} className="block font-bold">
                              {word}
                            </span>
                          ))}
                        </h4>
                        <p className="text-[7px] leading-relaxed text-[#495464] line-clamp-3">
                          {previewDesc}
                        </p>
                        {(config.heroShowButtons ?? true) && (
                          <div className={previewDevice === "desktop" ? "flex gap-1.5 pt-1" : "flex flex-col items-center gap-1 pt-1"}>
                            <span className="px-2 py-1 bg-[#495464] text-white text-[6px] uppercase tracking-[0.15em] rounded-none">
                              {config.heroPrimaryBtnText || "See Collection"}
                            </span>
                            <span className="px-2 py-1 border border-[rgba(187,191,202,0.5)] text-[#495464] text-[6px] uppercase tracking-[0.15em]">
                              {config.heroSecondaryBtnText || "Explore"}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Mini right image column (contain, centered, arrows) */}
                      <div className="relative w-full aspect-square lg:aspect-auto lg:h-full flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewActive}
                          alt="Hero preview"
                          className="max-w-full max-h-full object-contain"
                        />
                        {previewCanCycle && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setHeroPreviewIndex((safePreviewIndex - 1 + previewImages.length) % previewImages.length)
                              }
                              className="absolute left-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/90 border border-[rgba(187,191,202,0.4)] text-[#495464] flex items-center justify-center"
                              aria-label="Previous preview image"
                            >
                              <ChevronLeft className="w-3 h-3" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setHeroPreviewIndex((safePreviewIndex + 1) % previewImages.length)}
                              className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/90 border border-[rgba(187,191,202,0.4)] text-[#495464] flex items-center justify-center"
                              aria-label="Next preview image"
                            >
                              <ChevronRight className="w-3 h-3" strokeWidth={1.5} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {(config.heroShowCounter ?? true) && previewCanCycle && (
                      <div className="absolute bottom-2 right-3 text-[8px] font-medium tracking-[0.25em] text-[#495464]/70">
                        {String(safePreviewIndex + 1).padStart(2, "0")} / {String(previewImages.length).padStart(2, "0")}
                      </div>
                    )}

                    <div className="absolute top-2 left-2 bg-[#181A1D]/80 text-[#F4F4F2] text-[9px] uppercase px-2 py-0.5 tracking-wider flex items-center gap-1.5 z-10 pointer-events-none">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>{previewDevice} view</span>
                    </div>
                  </div>

                  {/* Hero Settings — feature toggles for the minimal layout */}
                  <div className="bg-[#E8E8E8]/70 border border-[#BBBFCA]/40 p-3 space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-[#495464] pb-1">
                      Hero Settings
                    </div>
                    <HeroToggle
                      label="Show hero buttons"
                      hint="Primary + secondary calls to action under the description"
                      checked={config.heroShowButtons ?? true}
                      onChange={(v) => setConfig({ ...config, heroShowButtons: v })}
                    />
                    <HeroToggle
                      label="Show image carousel"
                      hint="Arrows + swipe navigation (needs 2+ images)"
                      checked={config.heroShowCarousel ?? true}
                      onChange={(v) => setConfig({ ...config, heroShowCarousel: v })}
                    />
                    <HeroToggle
                      label="Show image counter"
                      hint="The “01 / 03” indicator under the watch image"
                      checked={config.heroShowCounter ?? true}
                      onChange={(v) => setConfig({ ...config, heroShowCounter: v })}
                    />
                  </div>

                  {/* Upload Controls — legacy fallback image (used by the new
                      minimal hero ONLY when the carousel list is empty) */}
                  <div className="space-y-3">
                    {/* Desktop Upload */}
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                        Fallback Hero Image (shown when the carousel is empty)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={(e) => handleFileUpload(e, "desktop")}
                          accept="image/*"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingDesktop}
                          className="flex-1 inline-flex items-center justify-center gap-2 bg-[#495464] text-[#F4F4F2] py-2 px-3 text-[11px] uppercase tracking-wider font-medium hover:bg-[#363E4B] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {uploadingDesktop ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{uploadingDesktop ? "Sharpening Ultra-Res..." : "Upload Desktop Hero"}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={config.heroImage}
                        onChange={(e) => setConfig({ ...config, heroImage: e.target.value })}
                        placeholder="Or paste image URL..."
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs font-mono mt-1"
                      />
                    </div>

                    {/* Mobile Portrait Upload */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] uppercase font-semibold text-[#495464]">
                          Mobile Portrait Image (Optional 9:16)
                        </label>
                        <span className="text-[9px] text-[#495464]/60">Fits mobile screens 1:1</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="file"
                          ref={mobileFileInputRef}
                          onChange={(e) => handleFileUpload(e, "mobile")}
                          accept="image/*"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => mobileFileInputRef.current?.click()}
                          disabled={uploadingMobile}
                          className="flex-1 inline-flex items-center justify-center gap-2 bg-[#BBBFCA]/50 text-[#495464] border border-[#BBBFCA] py-1.5 px-3 text-[11px] uppercase tracking-wider font-medium hover:bg-[#BBBFCA]/70 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {uploadingMobile ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Smartphone className="w-3.5 h-3.5" />
                          )}
                          <span>{uploadingMobile ? "Processing Mobile..." : "Upload Dedicated Mobile Hero"}</span>
                        </button>
                        {config.heroMobileImage && (
                          <button
                            type="button"
                            onClick={() => setConfig({ ...config, heroMobileImage: "" })}
                            className="text-[10px] uppercase text-red-600 hover:underline px-2"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={config.heroMobileImage || ""}
                        onChange={(e) => setConfig({ ...config, heroMobileImage: e.target.value })}
                        placeholder="Optional mobile image URL (leaves empty to share desktop image)"
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs font-mono mt-1"
                      />
                    </div>
                  </div>
                </div>

                {/* Right: new hero content + carousel manager, legacy settings
                    collapsed at the bottom */}
                <div className="lg:col-span-7 space-y-6 text-xs">
                  {/* ── HERO CONTENT (minimal layout) ── */}
                  <div className="bg-[#E8E8E8]/70 border border-[#BBBFCA]/50 p-4 space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-[#BBBFCA]/30">
                      <Type className="w-4 h-4 text-[#495464]" />
                      <span className="text-[11px] uppercase font-bold text-[#495464] tracking-wider">
                        Hero Content
                      </span>
                      <span className="text-[9px] text-[#495464]/60">
                        Heading lines are editable
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                        Collection Label (small eyebrow above the heading)
                      </label>
                      <input
                        type="text"
                        value={config.heroCollectionLabel ?? ""}
                        onChange={(e) => setConfig({ ...config, heroCollectionLabel: e.target.value })}
                        placeholder="Praeludium Collection"
                        className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2.5 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                        Heading — first line
                      </label>
                      <input
                        type="text"
                        value={config.heroHeadlineLine1 ?? ""}
                        onChange={(e) => setConfig({ ...config, heroHeadlineLine1: e.target.value })}
                        placeholder="The"
                        className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2.5 text-xs font-inter"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                        Heading — continuation
                      </label>
                      <input
                        type="text"
                        value={config.heroHeadlineLine2 ?? ""}
                        onChange={(e) => setConfig({ ...config, heroHeadlineLine2: e.target.value })}
                        placeholder="Praeludium Chronograph"
                        className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2.5 text-xs font-inter"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#495464] mb-1">
                        Description (short, under the heading)
                      </label>
                      <textarea
                        rows={2}
                        value={config.heroDescription ?? ""}
                        onChange={(e) => setConfig({ ...config, heroDescription: e.target.value })}
                        placeholder="The watch combines the typical sleek design of the Praeludium collection with the sportiness, robustness and functionality of a chronograph."
                        className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2.5 text-xs resize-y"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          Primary button label
                        </label>
                        <input
                          type="text"
                          value={config.heroPrimaryBtnText ?? ""}
                          onChange={(e) => setConfig({ ...config, heroPrimaryBtnText: e.target.value })}
                          placeholder="See Collection"
                          className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          Primary button destination
                        </label>
                        <input
                          type="text"
                          value={config.heroPrimaryBtnLink ?? ""}
                          onChange={(e) => setConfig({ ...config, heroPrimaryBtnLink: e.target.value })}
                          placeholder="/products"
                          className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          Secondary button label
                        </label>
                        <input
                          type="text"
                          value={config.heroSecondaryBtnText ?? ""}
                          onChange={(e) => setConfig({ ...config, heroSecondaryBtnText: e.target.value })}
                          placeholder="Explore"
                          className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          Secondary button destination
                        </label>
                        <input
                          type="text"
                          value={config.heroSecondaryBtnLink ?? ""}
                          onChange={(e) => setConfig({ ...config, heroSecondaryBtnLink: e.target.value })}
                          placeholder="/collections"
                          className="w-full bg-[#F4F4F2] border border-[#BBBFCA] p-2 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <p className="text-[9px] text-[#495464]/60">
                      Buttons appear only when “Show hero buttons” is on (settings, left column). Internal
                      paths like /products or /collections/chrono, or full https:// URLs.
                    </p>
                  </div>

                  {/* ── HERO IMAGES (carousel) ── */}
                  <div className="bg-[#E8E8E8]/70 border border-[#BBBFCA]/50 p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-[#BBBFCA]/30">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-[#495464]" />
                        <span className="text-[11px] uppercase font-bold text-[#495464] tracking-wider">
                          Hero Images (Carousel)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => heroImagesInputRef.current?.click()}
                        disabled={uploadingHeroImages}
                        className="inline-flex items-center gap-1.5 bg-[#495464] text-[#F4F4F2] px-3 py-1.5 text-[10px] uppercase tracking-wider font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {uploadingHeroImages ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingHeroImages ? "Uploading..." : "Add Images"}</span>
                      </button>
                      <input
                        type="file"
                        ref={heroImagesInputRef}
                        onChange={handleHeroImagesUpload}
                        accept="image/*"
                        multiple
                        className="hidden"
                      />
                    </div>

                    {heroImages.length === 0 ? (
                      <p className="text-[10px] text-[#495464]/70 py-2">
                        No carousel images yet — the fallback hero image is shown. Upload watch shots
                        (transparent PNG or clean background) to build the carousel; reorder, remove,
                        set a default and add alt text below.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {heroImages.map((img, i) => {
                          const isDefault = i === (config.heroDefaultImage ?? 0);
                          return (
                            <div key={`${img.url}-${i}`} className="flex items-center gap-3 bg-[#F4F4F2] border border-[#BBBFCA]/40 p-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.url}
                                alt={img.alt || `Hero image ${i + 1}`}
                                className="w-14 h-14 object-contain bg-white border border-[#BBBFCA]/30 flex-shrink-0"
                              />
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-[9px] font-mono text-[#495464]/60">#{i + 1}</span>
                                  {isDefault && (
                                    <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wider text-[#495464]">
                                      <Star className="w-3 h-3 fill-current" /> Default
                                    </span>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={img.alt || ""}
                                  onChange={(e) => updateHeroImageAlt(i, e.target.value)}
                                  placeholder="Alt text (accessibility)…"
                                  className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-1.5 text-[10px]"
                                />
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setHeroDefaultImage(i)}
                                  title="Set as default image"
                                  className={`p-1.5 border transition-colors cursor-pointer ${
                                    isDefault
                                      ? "border-[#495464] bg-[#495464] text-white"
                                      : "border-[#BBBFCA] text-[#495464] hover:border-[#495464]"
                                  }`}
                                >
                                  <Star className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveHeroImage(i, -1)}
                                  disabled={i === 0}
                                  title="Move up"
                                  className="p-1.5 border border-[#BBBFCA] text-[#495464] hover:border-[#495464] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveHeroImage(i, 1)}
                                  disabled={i === heroImages.length - 1}
                                  title="Move down"
                                  className="p-1.5 border border-[#BBBFCA] text-[#495464] hover:border-[#495464] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeHeroImage(i)}
                                  title="Remove image"
                                  className="p-1.5 border border-[#BBBFCA] text-red-600 hover:border-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ── LEGACY full-bleed hero settings (collapsed) ── */}
                  <details className="bg-[#E8E8E8]/40 border border-[#BBBFCA]/40 p-4">
                    <summary className="cursor-pointer select-none text-[11px] uppercase font-bold text-[#495464] tracking-wider flex items-center gap-2 list-none">
                      <Palette className="w-4 h-4 text-[#495464]" />
                      Legacy full-bleed hero settings (advanced)
                    </summary>
                    <p className="text-[9px] text-[#495464]/60 mt-2 mb-3">
                      These fields drive the previous full-screen hero design. The current minimal
                      layout uses the sections above; keep the fallback image upload active so the
                      hero still renders if the carousel list is emptied.
                    </p>
                  {/* COLOR SELECTION TOOL - RIGHT NEXT TO TEXT FORM */}
                  <div className="bg-[#E8E8E8]/70 border border-[#BBBFCA]/50 p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-[#BBBFCA]/30">
                      <div className="flex items-center gap-2">
                        <Palette className="w-4 h-4 text-[#495464]" />
                        <span className="text-[11px] uppercase font-bold text-[#495464] tracking-wider">
                          Hero Text Color Selector
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-[#495464] uppercase font-semibold">
                          {config.heroTextColor || "#FFFFFF"}
                        </span>
                        <div
                          className="w-5 h-5 rounded-full border border-black/20 shadow-xs"
                          style={{ backgroundColor: config.heroTextColor || "#FFFFFF" }}
                        />
                      </div>
                    </div>

                    <p className="text-[10px] text-[#495464]/70">
                      Instantly change the headline, edition subtitle, and CTA button text color to contrast with your photo:
                    </p>

                    {/* Color Input + Preset Swatches */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {/* Native HTML Color Picker */}
                      <label className="relative inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F4F4F2] border border-[#BBBFCA] cursor-pointer hover:border-[#495464] transition-colors">
                        <input
                          type="color"
                          value={config.heroTextColor || "#FFFFFF"}
                          onChange={(e) =>
                            setConfig({ ...config, heroTextColor: e.target.value.toUpperCase() })
                          }
                          className="w-4 h-4 rounded-none cursor-pointer border-0 p-0 bg-transparent"
                        />
                        <span className="text-[10px] font-mono font-medium text-[#495464]">
                          Custom Color
                        </span>
                      </label>

                      {/* Swatches */}
                      {COLOR_PRESETS.map((preset) => {
                        const isSelected =
                          (config.heroTextColor || "#FFFFFF").toUpperCase() === preset.value.toUpperCase();
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() =>
                              setConfig({ ...config, heroTextColor: preset.value })
                            }
                            title={preset.name}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-[10px] font-medium transition-all cursor-pointer ${
                              isSelected
                                ? "border-[#495464] bg-[#495464] text-white shadow-xs"
                                : "border-[#BBBFCA] bg-[#F4F4F2] text-[#495464] hover:border-[#495464]"
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-black/20"
                              style={{ backgroundColor: preset.value }}
                            />
                            <span>{preset.name}</span>
                            {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Text Inputs */}
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] uppercase font-semibold text-[#495464]">
                          Hero Season Tagline / Subtitle
                        </label>
                        <span
                          className="text-[10px] font-mono font-medium"
                          style={{ color: config.heroTextColor || "#FFFFFF" }}
                        >
                          ● Live Color
                        </span>
                      </div>
                      <input
                        type="text"
                        value={config.heroSubtitle}
                        onChange={(e) => setConfig({ ...config, heroSubtitle: e.target.value })}
                        placeholder="EDITION 01 • AUTUMN / WINTER 2026"
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2.5 text-xs font-mono"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] uppercase font-semibold text-[#495464]">
                          Main Hero Headline
                        </label>
                        <span
                          className="text-[10px] font-mono font-medium"
                          style={{ color: config.heroTextColor || "#FFFFFF" }}
                        >
                          ● Live Color
                        </span>
                      </div>
                      <input
                        type="text"
                        value={config.heroTitle}
                        onChange={(e) => setConfig({ ...config, heroTitle: e.target.value })}
                        placeholder="ARCHITECTURAL ELEGANCE"
                        className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2.5 text-xs font-serif text-base"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          CTA Button Text
                        </label>
                        <input
                          type="text"
                          value={config.heroCtaText}
                          onChange={(e) => setConfig({ ...config, heroCtaText: e.target.value })}
                          placeholder="Explore Collection"
                          className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                          CTA Destination URL
                        </label>
                        <input
                          type="text"
                          value={config.heroCtaLink}
                          onChange={(e) => setConfig({ ...config, heroCtaLink: e.target.value })}
                          placeholder="/products"
                          className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                  </details>
                </div>
              </div>
            </div>

            {/* SECTION 2: FEATURED PRODUCTS HEADLINE */}
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#BBBFCA]/30">
                <Type className="w-4 h-4 text-[#495464]" />
                <h3 className="font-serif text-base font-medium text-[#495464]">
                  2. Featured Essentials Section Headline
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                    Section Subtitle / Tag
                  </label>
                  <input
                    type="text"
                    value={config.featuredSubtitle}
                    onChange={(e) => setConfig({ ...config, featuredSubtitle: e.target.value })}
                    placeholder="SELECTION OF THE SEASON"
                    className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                    Main Section Title
                  </label>
                  <input
                    type="text"
                    value={config.featuredTitle}
                    onChange={(e) => setConfig({ ...config, featuredTitle: e.target.value })}
                    placeholder="Featured Essentials"
                    className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2.5 text-xs font-serif"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 3: EDITORIAL STORYTELLING */}
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#BBBFCA]/30">
                <ImageIcon className="w-4 h-4 text-[#495464]" />
                <h3 className="font-serif text-base font-medium text-[#495464]">
                  3. Editorial Storytelling Section
                </h3>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                    Quote Topic (e.g. watches, clothes, silk)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quoteTopic}
                      onChange={(e) => setQuoteTopic(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleGenerateQuote();
                        }
                      }}
                      placeholder="watches"
                      maxLength={60}
                      className="flex-1 bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateQuote}
                      disabled={generatingQuote || !quoteTopic.trim()}
                      className="inline-flex items-center justify-center gap-1.5 bg-[#495464] text-[#F4F4F2] px-3 py-2 text-[10px] uppercase tracking-wider font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-50 cursor-pointer min-w-[110px]"
                    >
                      {generatingQuote ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {generatingQuote ? "Writing..." : "Generate Quote"}
                    </button>
                  </div>

                  <label className="block text-[10px] uppercase font-semibold mt-3 mb-1 text-[#495464]">
                    Editorial Manifesto / Quote <span className="text-[#495464]/60 normal-case">(exact text shown on the homepage — locked)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={config.editorialQuote}
                    readOnly
                    placeholder="Type a topic above and generate — the quote is generated for you and cannot be hand-edited."
                    className="w-full bg-[#E8E8E8]/50 border border-[#BBBFCA] p-2.5 text-xs opacity-90 cursor-not-allowed"
                  />
                  <p className="mt-1 text-[9px] text-[#495464]/70">
                    Non-editable by design: regenerate with a different topic, then "Save &amp; Publish" pushes this exact quote to the homepage.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Quote section image editor — the image rendered in the
                      Editorial (quote) section on the storefront */}
                  <div>
                    <label className="block text-[10px] uppercase font-semibold mb-1 text-[#495464]">
                      Quote Section Image
                    </label>
                    <input
                      type="file"
                      ref={editorialImageInputRef}
                      onChange={(e) => handleFileUpload(e, "editorial")}
                      accept="image/*"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => editorialImageInputRef.current?.click()}
                      className="w-full mb-1 inline-flex items-center justify-center gap-2 bg-[#495464] text-[#F4F4F2] py-2 px-3 text-[10px] uppercase tracking-wider font-medium hover:bg-[#363E4B] transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Editorial Image
                    </button>
                    <input
                      type="text"
                      value={config.editorialImage1}
                      onChange={(e) => setConfig({ ...config, editorialImage1: e.target.value })}
                      className="w-full bg-[#E8E8E8] border border-[#BBBFCA] p-2 text-xs font-mono"
                    />
                    <p className="mt-1 text-[9px] text-[#495464]/70">
                      Edits the image shown in the quote section below.
                    </p>
                  </div>

                  {/* Live demo — full mockup of the quote (Editorial) section,
                      mirroring the storefront layout of components/home/EditorialSection.tsx */}
                  <div className="relative bg-[#E8E8E8] border border-[#BBBFCA]/60 overflow-hidden shadow-sm">
                    <div className="absolute top-2 left-2 bg-black/80 text-white text-[9px] uppercase px-2 py-0.5 tracking-wider flex items-center gap-1.5 z-10 pointer-events-none">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Quote section demo</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4">
                      {/* Text column (mirrors the storefront's small-quote layout) */}
                      <div className="flex flex-col justify-center space-y-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="h-1 w-1 rounded-full bg-[#181a1d]" />
                          <span className="text-[8px] uppercase tracking-[0.2em] text-[#495464]/80 font-semibold font-mono">
                            SHOPY ATELIER
                          </span>
                        </div>
                        <p className="font-serif text-[#181a1d] leading-snug text-sm">
                          {config.editorialQuote ||
                            "The right watch changes how you carry yourself and how the room sees you. One piece, instant authority."}
                        </p>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#495464] text-[#F4F4F2] text-[8px] tracking-widest uppercase font-medium w-fit">
                          Claim Your Signature Silhouette
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                      {/* Image column (mirrors the storefront's right column) */}
                      <div className="relative aspect-[4/3] sm:aspect-auto sm:h-full bg-[#BBBFCA]/20 overflow-hidden border border-[#BBBFCA]/30">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={config.editorialImage1 || "/atelier-still-life.jpg"}
                          alt="Quote section image demo"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Save Bar */}
            <div className="flex justify-end pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[#495464] text-[#F4F4F2] px-8 py-3 text-xs uppercase tracking-widest font-medium hover:bg-[#363E4B] transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "Publishing Changes..." : "Save & Publish to Storefront"}</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
