import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Riders" };

export default function CustomersPage() {
  return (
    <ComingSoon
      title="Riders & motorcycles"
      description="Rider profiles with phone, NIN, photo and next of kin; their bikes, visit history, payments and any debts."
    />
  );
}
