/**
 * Staff usually have a phone number but no email. Firebase email/password auth
 * needs an email, so a staff phone number is mapped to an internal login email
 * that nobody ever sees: 0772123456 → 256772123456@staff.parkezzy.app.
 * Admins can sign in with their real email; staff sign in with phone + password.
 */

export const STAFF_LOGIN_DOMAIN = "staff.parkezzy.app";

/** Normalise a Ugandan-style phone number to international digits: "0772 123 456" → "256772123456". */
export function normalizePhone(input: string, countryCode = "256"): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  if (/^\+\d{9,15}$/.test(digits)) return digits.slice(1);
  if (/^0\d{9}$/.test(digits)) return countryCode + digits.slice(1);
  if (new RegExp(`^${countryCode}\\d{9}$`).test(digits)) return digits;
  if (/^\d{9}$/.test(digits)) return countryCode + digits;
  return null;
}

export function staffLoginEmail(phone: string): string | null {
  const normalized = normalizePhone(phone);
  return normalized ? `${normalized}@${STAFF_LOGIN_DOMAIN}` : null;
}

export function isStaffLoginEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${STAFF_LOGIN_DOMAIN}`);
}

/** What the person typed on the login screen → the email Firebase should use. */
export function loginEmailFor(identifier: string): string | null {
  const value = identifier.trim();
  if (value.includes("@")) return value.toLowerCase();
  return staffLoginEmail(value);
}

/** "256772123456" → "0772 123 456" for display. */
export function formatPhone(international: string | null | undefined): string {
  if (!international) return "";
  const m = international.match(/^256(\d{3})(\d{3})(\d{3})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : `+${international}`;
}
