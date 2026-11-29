import { z } from "zod";
import { normalizePhone } from "@/lib/auth/identity";
import { ROLES } from "@/lib/auth/roles";

export const newStaffSchema = z.object({
  displayName: z.string().trim().min(2, "Enter the staff member's name").max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, "Enter a valid phone number, e.g. 0772 123 456"),
  password: z.string().min(6, "Password must be at least 6 characters").max(64),
  role: z.enum(ROLES),
});

export type NewStaffForm = z.infer<typeof newStaffSchema>;
