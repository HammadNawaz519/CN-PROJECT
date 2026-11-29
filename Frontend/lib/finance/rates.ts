/**
 * SHOPY FINANCE RATES — SINGLE SOURCE OF TRUTH (pure constants; safe to import
 * from server modules, client components, and test scripts alike).
 *
 * Everything money-adjacent in the admin dashboard, order panel, dashboard
 * aggregate and the Google Sheets mirror reads its percentages/rates from
 * HERE — change a rate once, and every surface matches.
 *
 * ── Product taxes (applied ONCE to the discounted product value) ──
 *  - Sales tax: 2% on every method (independently applicable; preserved).
 *  - Income-tax withholding is METHOD-SPECIFIC (see INCOME_TAX_RATE_BY_METHOD):
 *      COD                 → 2%  (traditional retail withholding, unchanged)
 *      Bank Transfer / Raast → 1% (qualifying digital e-commerce withholding)
 *
 *  LEGAL NOTE: these rates are SHOPY business-configured withholding
 *  ESTIMATES, not a claim that the specific FBR provision has been verified.
 *  They are kept here so they can be adjusted in ONE place.
 *
 * ── Digital gateway / processing fee ──
 *  No assumed gateway charge is applied to ANY method (COD 0, Bank 0,
 *  Card 0). A real bank charge could be configured per method here if it
 *  ever exists; there is no arbitrary gateway fee.
 */

/** The payment-method family the finance engine reasons about. */
export type PaymentMethodFamily = "cod" | "bank";

/** Sales tax — applies to the discounted product value for EVERY method. */
export const SALES_TAX_RATE = 0.02;

/**
 * Income-tax withholding by payment-method family. The only rate that
 * differs per method: Bank Transfer / Raast is a qualifying digital
 * e-commerce transaction and withholds 1%; COD keeps the traditional 2%;
 */
export const INCOME_TAX_RATE_BY_METHOD: Record<PaymentMethodFamily, number> = {
  cod: 0.02,
  bank: 0.01,
} as const;

/**
 * Digital gateway / processing fee by method. No assumed gateway charge is
 * applied anywhere (no COD collection fee, no Bank/Raast fee). If a
 * REAL, separately-configured bank charge is ever added, it
 * belongs here — never invented ad hoc in the engines.
 */
export const DIGITAL_FEE_RATE_BY_METHOD: Record<PaymentMethodFamily, number> = {
  cod: 0,
  bank: 0,
} as const;

export function incomeTaxRateFor(method: PaymentMethodFamily): number {
  return INCOME_TAX_RATE_BY_METHOD[method] ?? INCOME_TAX_RATE_BY_METHOD.cod;
}

export function salesTaxRateFor(_method: PaymentMethodFamily): number {
  return SALES_TAX_RATE;
}

export function digitalFeeRateFor(method: PaymentMethodFamily): number {
  return DIGITAL_FEE_RATE_BY_METHOD[method] ?? 0;
}

/**
 * Back-compat defaults (== COD rates): the dashboard "Est. Tax" card and the
 * COD order panel are COD-specific, so they label with the COD figures.
 * Kept so existing imports/labels keep compiling unchanged.
 */
export const TAX_RATES = {
  income: INCOME_TAX_RATE_BY_METHOD.cod,
  sales: SALES_TAX_RATE,
} as const;

/** Retained for import-compat. No method carries an assumed gateway fee. */
export const DIGITAL_PAYMENT_FEE_RATE = 0;

/** Whole-number percent helpers for labels (derived, never hand-edited). */
export function incomeTaxPctFor(method: PaymentMethodFamily): number {
  return Math.round(incomeTaxRateFor(method) * 100 * 100) / 100;
}
export function salesTaxPctFor(method: PaymentMethodFamily): number {
  return Math.round(salesTaxRateFor(method) * 100 * 100) / 100;
}
export function incomeTaxPct(): number {
  return Math.round(TAX_RATES.income * 100 * 100) / 100;
}
export function salesTaxPct(): number {
  return Math.round(TAX_RATES.sales * 100 * 100) / 100;
}
export function digitalFeePct(): number {
  return Math.round(DIGITAL_PAYMENT_FEE_RATE * 100 * 100) / 100;
}
