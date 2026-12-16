import Link from "next/link";
import { cn } from "@/lib/utils";

// The mark is a day line: it comes down, turns, and ends at a lit node. Also an L.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="5 1 26 30" aria-hidden className={cn("h-8 w-7 shrink-0", className)}>
      <path d="M8 4v13a8 8 0 0 0 8 8h4" className="fill-none stroke-primary" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="25" cy="25" r="5" className="fill-secondary" />
    </svg>
  );
}

// Always goes home. "/" sends each person to their own first page.
export function Logo({ className, markOnly }: { className?: string; markOnly?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Lumio home"
      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-control text-[1.625rem] font-semibold leading-none tracking-[-0.045em]", className)}
    >
      <LogoMark />
      {!markOnly && "Lumio"}
    </Link>
  );
}
