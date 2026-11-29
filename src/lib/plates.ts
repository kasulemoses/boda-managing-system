/**
 * Number plates. A plate's "key" (uppercase letters and digits only) is used
 * as the motorcycle document ID, so "UEK 123A", "uek123a" and "UEK-123A" are
 * the same bike and duplicates are impossible.
 */

/** "uek-123 a" → "UEK123A". Returns null if it can't be a plate. */
export function plateKey(input: string): string | null {
  const key = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (key.length < 3 || key.length > 10) return null;
  if (!/[0-9]/.test(key) || !/[A-Z]/.test(key)) return null;
  return key;
}

/** "UEK123A" → "UEK 123A"; "UG1234M" → "UG 1234M". Unknown shapes are left as-is. */
export function formatPlate(input: string): string {
  const key = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]+)(\d+)([A-Z]*)$/.exec(key);
  return m ? `${m[1]} ${m[2]}${m[3]}` : key;
}

/** True if what the user typed looks more like a plate than a name or phone. */
export function looksLikePlate(input: string): boolean {
  const key = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{1,4}\d/.test(key);
}
