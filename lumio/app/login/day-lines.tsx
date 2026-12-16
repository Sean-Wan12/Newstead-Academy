import { MOMENTS, MomentNode } from "@/components/moment";
import type { DayEventKind } from "@/lib/day";
import { cn } from "@/lib/utils";

// The kinds of moment Lumio keeps, each on its own line, all running into the sign-in form.
// Drawn from the form outwards: x is the distance to the left of the form (or of its right edge on
// phones), so the lines always meet it and simply carry on past the edge of any screen.

const REACH = 2400;
const R = 14;
const x = (fromForm: number) => REACH - fromForm;

type Line = { kind: DayEventKind; label: string; y: number; node: number; turn: number };

function Labels({ lines }: { lines: Line[] }) {
  return lines.map(({ kind, label, y, node }) => (
    <span
      key={kind}
      className="absolute flex -translate-y-1/2 items-center gap-2 bg-background pr-2.5 text-[0.9375rem] font-medium text-foreground"
      style={{ left: x(node), top: y }}
    >
      <MomentNode kind={kind} size={30} />
      {label}
    </span>
  ));
}

const draw = { pathLength: 1, strokeDasharray: 1, className: "animate-draw" };

const ACROSS_HEIGHT = 310;
const TRUNK_Y = 92;
const ACROSS: Line[] = [
  { kind: "meal", label: "Meals", y: 24, node: 520, turn: 372 },
  { kind: "nap", label: "Naps", y: 160, node: 452, turn: 268 },
  { kind: "photo", label: "Photos", y: 222, node: 376, turn: 180 },
  { kind: "note", label: "Notes", y: 284, node: 290, turn: 92 },
];

// Wide screens: from the left edge of the page, joining the day one by one, into the side of the form.
export function LinesAcross() {
  return (
    <div aria-hidden className="pointer-events-none absolute -right-20 top-full z-10 hidden lg:block" style={{ width: REACH, height: ACROSS_HEIGHT, marginTop: 20 }}>
      <svg width={REACH} height={ACROSS_HEIGHT} className="absolute inset-0 fill-none stroke-2 [&_path]:stroke-current">
        {ACROSS.map(({ kind, y, node, turn }) => {
          const up = y > TRUNK_Y ? -1 : 1;
          return (
            <g key={kind} className={MOMENTS[kind].tone}>
              <path d={`M0,${y} H${x(turn) - R} Q${x(turn)},${y} ${x(turn)},${y + R * up} V${TRUNK_Y - R * up} Q${x(turn)},${TRUNK_Y} ${x(turn) + R},${TRUNK_Y}`} {...draw} />
              {kind === "nap" && <path d={`M${x(node) + 90},${y} H${x(turn) - 46}`} style={{ strokeWidth: 10 }} strokeLinecap="round" />}
            </g>
          );
        })}
        <path d={`M0,${TRUNK_Y} H${REACH}`} {...draw} className="animate-draw text-line-day" />
      </svg>
      <Labels lines={[...ACROSS, { kind: "in", label: "Check-in", y: TRUNK_Y, node: 620, turn: 0 }]} />
      <span className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-secondary" style={{ left: REACH, top: TRUNK_Y }} />
    </div>
  );
}

const DOWN_HEIGHT = 148;
const DOWN: Line[] = [
  { kind: "in", label: "Check-in", y: 18, node: 264, turn: 34 },
  { kind: "meal", label: "Meals", y: 58, node: 242, turn: 68 },
  { kind: "photo", label: "Photos", y: 98, node: 220, turn: 102 },
];

// Phones and tablets: from the left edge of the screen, then down into the top of the form.
export function LinesDown() {
  return (
    <div aria-hidden className="pointer-events-none relative mt-6 lg:hidden" style={{ height: DOWN_HEIGHT }}>
      <div className="absolute right-0 top-0" style={{ width: REACH, height: DOWN_HEIGHT }}>
        <svg width={REACH} height={DOWN_HEIGHT} className="absolute inset-0 fill-none stroke-2 [&_path]:stroke-current">
          {DOWN.map(({ kind, y, turn }) => (
            <path
              key={kind}
              d={`M0,${y} H${x(turn) - R} Q${x(turn)},${y} ${x(turn)},${y + R} V${DOWN_HEIGHT}`}
              {...draw}
              className={cn("animate-draw", MOMENTS[kind].tone)}
            />
          ))}
        </svg>
        <Labels lines={DOWN} />
      </div>
    </div>
  );
}
