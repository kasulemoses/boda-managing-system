import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Bring in" };

export default function CheckInPage() {
  return (
    <ComingSoon
      title="Bring a bike in"
      description="Search the plate, confirm the rider, pick day or night, note belongings and issue a ticket number — in under 20 seconds."
    />
  );
}
