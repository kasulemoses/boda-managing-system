import { z } from "zod";

/** Uganda-style phone: accepts 07XXXXXXXX, 2567XXXXXXXX or +2567XXXXXXXX (spaces allowed). */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+?\d{9,15}|0\d{9})$/, "Enter a valid phone number"));

export const createOrganizationSchema = z.object({
  orgName: z.string().trim().min(2, "Parking name is too short").max(80),
  branchName: z.string().trim().min(2, "Branch name is too short").max(80),
  location: z.string().trim().max(120).optional().default(""),
  phone: z
    .union([z.literal(""), phoneSchema])
    .optional()
    .default(""),
  ownerName: z.string().trim().min(2, "Enter your name").max(80),
  currency: z.string().trim().length(3).toUpperCase().default("UGX"),
  timezone: z.string().trim().min(3).default("Africa/Kampala"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

/** Ticket prefix from a branch name: "Kireka Stage" → "K". */
export function ticketPrefixFor(branchName: string): string {
  const letter = branchName.trim().match(/[a-z]/i)?.[0];
  return (letter ?? "A").toUpperCase();
}

export const orgUpdateSchema = z.object({
  name: z.string().trim().min(2, "Parking name is too short").max(80),
  phone: z.union([z.literal(""), phoneSchema]),
  receiptFooter: z.string().trim().max(200, "Maximum 200 characters"),
  allowCreditRelease: z.boolean(),
});
export type OrgUpdateInput = z.infer<typeof orgUpdateSchema>;

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Branch name is too short").max(80),
  location: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === "" ? null : v)),
  ticketPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{1,3}$/, "1 to 3 letters, e.g. K or KR"),
  capacity: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,6}$/.test(v), "Enter a whole number")
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || v >= 1, "Must be at least 1"),
});
export type BranchInput = z.infer<typeof branchSchema>;
