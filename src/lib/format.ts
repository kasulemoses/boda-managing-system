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
