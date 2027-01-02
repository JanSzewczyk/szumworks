import { getLanguage } from "@szumworks/shared/i18n/language";

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** Whole minutes, at least one. */
export function formatMinutes(ms: number): string {
  return `${Math.max(1, Math.floor(ms / 60_000))} min`;
}

/** Small steps cost fractions of a cent, which two digits would show as nothing. */
export function formatUsd(value: number): string {
  const digits = value > 0 && value < 1 ? 3 : 2;
  // react-doctor-disable-next-line react-doctor/js-hoist-intl -- the language and the digits are known only at the call
  return new Intl.NumberFormat(getLanguage(), {
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
    style: "currency"
  }).format(value);
}

/** A share from 0 to 1. */
export function formatPercent(value: number): string {
  // react-doctor-disable-next-line react-doctor/js-hoist-intl -- the language is known only at the call
  return new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: 0, style: "percent" }).format(value);
}

export function formatNumber(value: number): string {
  // react-doctor-disable-next-line react-doctor/js-hoist-intl -- the language is known only at the call
  return new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: 1 }).format(value);
}
