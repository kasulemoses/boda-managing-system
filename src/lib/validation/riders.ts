import { z } from "zod";
import { normalizePhone } from "@/lib/auth/identity";
import { plateKey } from "@/lib/plates";
import { VEHICLE_CATEGORIES } from "@/types/models";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maximum ${max} characters`)
    .transform((v) => (v === "" ? null : v));

const phone = z
  .string()
  .trim()
  .refine((v) => normalizePhone(v) !== null, "Enter a valid phone number, e.g. 0772 123 456")
  .transform((v) => normalizePhone(v)!);

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || normalizePhone(v) !== null, "Enter a valid phone number")
  .transform((v) => (v === "" ? null : normalizePhone(v)));

export const riderSchema = z.object({
  name: z.string().trim().min(2, "Enter the rider's name").max(80),
  phone,
  altPhone: optionalPhone,
  nextOfKinName: optionalText(80),
  nextOfKinPhone: optionalPhone,
  stage: optionalText(80),
  notes: optionalText(500),
  /** Ugandan NIN: 14 letters/digits, e.g. CM90012345ABCD. Stored privately. */
  nin: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => v === "" || /^[A-Z0-9]{14}$/.test(v),
      "A national ID number has 14 letters and digits",
    )
    .transform((v) => (v === "" ? null : v)),
});

export type RiderInput = z.infer<typeof riderSchema>;

export const bikeSchema = z.object({
  plate: z
    .string()
    .trim()
    .refine((v) => plateKey(v) !== null, "Enter a valid number plate, e.g. UEK 123A"),
  category: z.enum(VEHICLE_CATEGORIES),
  make: optionalText(40),
  model: optionalText(40),
  colour: optionalText(30),
  chassisNo: optionalText(30),
  engineNo: optionalText(30),
  ownerName: optionalText(80),
  ownerPhone: optionalPhone,
});

export type BikeInput = z.infer<typeof bikeSchema>;

/** Common makes in East Africa — suggestions only, anything can be typed. */
export const COMMON_MAKES = [
  "Bajaj",
  "TVS",
  "Honda",
  "Haojue",
  "Yamaha",
  "Hero",
  "Suzuki",
  "Dayun",
  "Lifan",
];

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}
