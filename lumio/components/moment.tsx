import { Camera, Droplet, LogIn, LogOut, Moon, StickyNote, TriangleAlert, Utensils, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DayEventKind } from "@/lib/day";

// One icon and one line colour for each kind of moment, used everywhere a day is drawn.
export const MOMENTS: Record<DayEventKind, { Icon: LucideIcon; tone: string }> = {
  in: { Icon: LogIn, tone: "text-line-day" },
  out: { Icon: LogOut, tone: "text-line-day" },
  meal: { Icon: Utensils, tone: "text-line-meal" },
  nap: { Icon: Moon, tone: "text-line-nap" },
  bathroom: { Icon: Droplet, tone: "text-line-bathroom" },
  photo: { Icon: Camera, tone: "text-line-photo" },
  note: { Icon: StickyNote, tone: "text-line-note" },
  incident: { Icon: TriangleAlert, tone: "text-line-incident" },
};

type NodeProps = { kind: DayEventKind; size?: number; className?: string; style?: React.CSSProperties };

// A moment on the line. The two ends of the day are solid, everything between is open.
export function MomentNode({ kind, size = 32, className, style }: NodeProps) {
  const { Icon, tone } = MOMENTS[kind];
  const end = kind === "in" || kind === "out";
  const icon = Math.round(size / 2);
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full border-2 border-current", tone, end ? "bg-current" : "bg-background", className)}
      style={{ width: size, height: size, ...style }}
    >
      <Icon className={cn(end && "text-background")} style={{ width: icon, height: icon }} />
    </span>
  );
}
