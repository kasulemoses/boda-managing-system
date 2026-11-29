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
