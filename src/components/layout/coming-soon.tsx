import { Construction } from "lucide-react";
import { Card } from "@/components/ui/misc";

export function ComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <Card className="mt-6 flex flex-col items-center gap-3 py-12 text-center">
        <Construction className="size-10 text-accent" aria-hidden="true" />
        <p className="font-semibold">Coming in Phase 1</p>
        <p className="max-w-sm text-sm text-muted">{description}</p>
      </Card>
    </div>
  );
}
