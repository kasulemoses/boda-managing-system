import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "In yard" };

export default function YardPage() {
  return (
    <ComingSoon
      title="Bikes in the yard"
      description="A live list of every motorcycle parked right now, with time in, amount due and overstay alerts."
    />
  );
}
