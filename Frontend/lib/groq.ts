export interface EditorialQuote {
  headline: string;
  subHeadline?: string;
  quote: string;
  author: string;
  reflection: string;
  theme: string;
  ctaText?: string;
}

const DEFAULT_QUOTE: EditorialQuote = {
  headline: "YOU DON'T DRESS TO BE NOTICED.",
  subHeadline: "YOU DRESS TO BE IMPOSSIBLE TO FORGET.",
  quote: "Presence is psychological leverage. The human subconscious decodes authority, poise, and prestige before a single word is spoken. When your silhouette is undeniable, respect is instantaneous.",
  author: "Maison SHOPY Atelier Philosophy",
  reflection: "Every piece you choose is an unspoken statement of standard. While ordinary garments disappear in hesitation, master-tailored organic fibers and architectural lines activate subconscious confidence and effortless magnetism. Refuse compromise. Elevate your presence today.",
  theme: "The Psychology of Distinction",
  ctaText: "Claim Your Signature Silhouette",
};

export async function fetchEditorialMotivationQuote(): Promise<EditorialQuote> {
  return DEFAULT_QUOTE;
}
