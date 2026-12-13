/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface FormatINROptions {
  decimals?: number;
  signed?: boolean;
  showSymbol?: boolean;
}

/**
 * Formats a numeric value using Indian Rupee conventions (en-IN grouping: 1,00,000.00).
 * Display-only formatter; never alters underlying numeric state or precision.
 */
export function formatINR(value: number | null | undefined, options: FormatINROptions = {}): string {
  const { decimals = 2, signed = false, showSymbol = true } = options;
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const isNegative = num < 0;
  const absNum = Math.abs(num);

  const formattedNumber = absNum.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const prefixSymbol = showSymbol ? '₹' : '';
  if (isNegative) return `-${prefixSymbol}${formattedNumber}`;
  if (signed && num > 0) return `+${prefixSymbol}${formattedNumber}`;
  if (signed && num === 0) return `${prefixSymbol}${formattedNumber}`;
  return `${prefixSymbol}${formattedNumber}`;
}

export function formatSignedINR(value: number | null | undefined, decimals = 2): string {
  return formatINR(value, { decimals, signed: true, showSymbol: true });
}

/**
 * Formats large Indian Rupee amounts using Thousand (K), Lakh (L), and Crore (Cr).
 */
export function formatINRCompact(value: number | null | undefined, decimals = 2): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(decimals)} Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(decimals)} L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${(abs / 1_000).toFixed(abs >= 10_000 ? 1 : decimals)} K`;
  }
  return formatINR(num, { decimals: abs === Math.floor(abs) ? 0 : decimals });
}

/**
 * Formats non-currency Indian quantities, strikes, and volumes using en-IN grouping.
 */
export function formatNumberIN(value: number | null | undefined, decimals = 0): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Formats Indian market share volume cleanly using Crore (Cr) and Lakh (L).
 */
export function formatVolumeIN(volume: number | null | undefined): string {
  const num = typeof volume === 'number' && Number.isFinite(volume) ? Math.max(0, volume) : 0;
  if (num >= 1_00_00_000) {
    return `${(num / 1_00_00_000).toFixed(2)} Cr`;
  }
  if (num >= 1_00_000) {
    return `${(num / 1_00_000).toFixed(2)} L`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1)} K`;
  }
  return formatNumberIN(num, 0);
}

export function formatPercent(value: number | null | undefined, decimals = 2, signed = true): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const prefix = signed && num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)}%`;
}
