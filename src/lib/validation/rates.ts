import { z } from "zod";
import { VEHICLE_CATEGORIES } from "@/types/models";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, e.g. 19:00");

const money = z.coerce
  .number({ error: "Enter an amount" })
  .int("Use whole shillings")
  .min(0, "Can't be negative")
  .max(10_000_000, "That amount is too large");

export const rateSchema = z
  .object({
    category: z.enum(VEHICLE_CATEGORIES),
    active: z.boolean(),
    nightAmount: money,
    dayAmount: money,
    nightStart: time,
    nightEnd: time,
    graceMinutes: z.coerce
      .number()
      .int("Use whole minutes")
      .min(0, "Can't be negative")
      .max(180, "Maximum 180 minutes"),
    payTiming: z.enum(["checkin", "checkout"]),
  })
  .refine((r) => r.nightStart !== r.nightEnd, {
    message: "Night start and end must be different",
    path: ["nightEnd"],
  });

export type RateInput = z.infer<typeof rateSchema>;

/** Sensible starting point for a new parking (Kampala-style night parking). */
export const DEFAULT_RATE: Omit<RateInput, "category"> = {
  active: true,
  nightAmount: 1000,
  dayAmount: 500,
  nightStart: "19:00",
  nightEnd: "07:00",
  graceMinutes: 15,
  payTiming: "checkout",
};
