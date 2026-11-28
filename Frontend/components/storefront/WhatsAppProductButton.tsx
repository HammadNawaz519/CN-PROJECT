"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl, normalizeWhatsAppNumber } from "@/lib/security/whatsapp";

interface WhatsAppProductButtonProps {
  product: {
    id: string;
    name: string;
    stockCount: number;
    inStock: boolean;
  };
}

export default function WhatsAppProductButton({ product }: WhatsAppProductButtonProps) {
  const [number, setNumber] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings/whatsapp", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("WhatsApp settings unavailable"))))
      .then((data) => setNumber(normalizeWhatsAppNumber(data.number)))
      .catch(() => setNumber(null));
  }, []);

  if (!number) return null;

  const isOutOfStock = !product.inStock || product.stockCount <= 0;
  const message = isOutOfStock
    ? `Hi SHOPY! When will "${product.name}" be back in stock?`
    : `Hi SHOPY! Is "${product.name}" available?`;

  return (
    <a
      href={buildWhatsAppUrl(number, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Ask SHOPY on WhatsApp if this product is available"
      className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2"
    >
      <MessageCircle className="h-6 w-6 text-white" aria-hidden="true" />
    </a>
  );
}
