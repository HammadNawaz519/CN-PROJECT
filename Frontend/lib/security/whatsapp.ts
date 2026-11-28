export function normalizeWhatsAppNumber(value: unknown): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, "");
  const international = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  if (!/^[1-9]\d{9,14}$/.test(international)) return null;
  return international;
}

export function buildWhatsAppUrl(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message.slice(0, 1000))}`;
}
