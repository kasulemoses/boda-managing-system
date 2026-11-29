/**
 * Format an integer amount in the currency's smallest unit.
 * UGX has no minor unit, so 1500 → "UGX 1,500".
 */
export function formatMoney(amount: number, currency = "UGX", locale = "en-UG"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "code",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace(/ /g, " ");
}

/** 755 → "12h 35m"; 50 → "50m"; 3000 → "2d 2h". */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
