"use client";

import { MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { buildWhatsAppUrl, normalizeWhatsAppNumber } from "@/lib/security/whatsapp";

export default function WhatsAppButton() {
  const pathname = usePathname() || "/";
  const [number, setNumber] = useState<string | null>(null);

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    fetch("/api/settings/whatsapp", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("WhatsApp settings unavailable"))))
      .then((data) => setNumber(normalizeWhatsAppNumber(data.number)))
      .catch(() => setNumber(null));
  }, [pathname]);

  if (pathname.startsWith("/admin") || pathname.startsWith("/product/") || !number) return null;

  const message = pathname.startsWith("/checkout")
    ? "Hi SHOPY! I need help with checkout."
    : pathname.startsWith("/order-confirmation")
      ? "Hi SHOPY! I need help with an order."
      : `Hi SHOPY! I need help with this page: ${
          typeof window !== "undefined" ? `${window.location.origin}${pathname}` : pathname
        }`;

  return (
    <a
      href={buildWhatsAppUrl(number, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with SHOPY on WhatsApp"
      className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2"
    >
      <MessageCircle className="h-6 w-6" aria-hidden="true" />
    </a>
  );
}
