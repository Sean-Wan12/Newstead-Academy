import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export function Allergies({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 text-[0.9375rem] font-semibold leading-snug text-destructive", className)}>
      <TriangleAlert className="mt-px size-4" />
      <span className="[overflow-wrap:anywhere]">Allergies: {text}</span>
    </p>
  );
}
