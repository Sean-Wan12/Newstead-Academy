"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toZonedTime } from "date-fns-tz";
import { cn, TIMEZONE } from "@/lib/utils";
import { formatTime } from "@/lib/dates";
import { MOMENTS, MomentNode } from "@/components/moment";
import type { DayEvent } from "@/lib/day";

const everyHalfMinute = (tick: () => void) => {
  const timer = setInterval(tick, 30_000);
  return () => clearInterval(timer);
};

// The current minute. Null on the server, so both sides draw the same first frame.
export function useNow(): number | null {
  const minute = useSyncExternalStore(everyHalfMinute, () => Math.floor(Date.now() / 60_000), () => null);
  return minute === null ? null : minute * 60_000;
}

const HOUR = 60;

// Minutes since midnight in Toronto.
function minuteOfDay(at: string | number) {
  const d = toZonedTime(at, TIMEZONE);
  return d.getHours() * HOUR + d.getMinutes();
}

export type DayRange = { start: number; end: number };

// The time axis shared by a room: 7 am to 6 pm, wider when something happened outside that.
export function dayRange(days: DayEvent[][], now: number | null, anyoneHere: boolean): DayRange {
  const times = days.flat().flatMap((e) => (e.until ? [e.at, e.until] : [e.at])).map(minuteOfDay);
  if (now && anyoneHere) times.push(minuteOfDay(now));
  return {
    start: Math.floor(Math.min(7 * HOUR, ...times) / HOUR) * HOUR,
    end: Math.ceil(Math.max(18 * HOUR, ...times) / HOUR) * HOUR,
  };
}

// Nodes are centred on their time, so the axis is inset by half a node at each end.
const place = (minute: number, { start, end }: DayRange, width: number, size: number) =>
  size / 2 + Math.min(1, Math.max(0, (minute - start) / (end - start))) * (width - size);

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const nodeSize = (width: number) => (width < 480 ? 24 : 28);

type Placed = { event: DayEvent; x: number; lane: number };

// Moments close together would cover each other, so they branch off above or below the line.
function layOut(events: DayEvent[], range: DayRange, width: number, size: number): Placed[] {
  const gap = size + 3;
  // The ends of the day and naps are part of the line itself, so they get first pick of it.
  const onLine = (e: DayEvent) => e.kind === "in" || e.kind === "out" || e.kind === "nap";
  const placed: Placed[] = [];
  for (const event of [...events.filter(onLine), ...events.filter((e) => !onLine(e))]) {
    let x = place(minuteOfDay(event.at), range, width, size);
    let lane: number | undefined;
    const free = (l: number) => !placed.some((p) => p.lane === l && Math.abs(p.x - x) < gap);
    while ((lane = [0, 1, -1].find(free)) === undefined && x + 4 <= width - size / 2) x += 4;
    placed.push({ event, x, lane: lane ?? 1 });
  }
  return placed;
}

// A quarter-turn off the day line and along to the moment.
function branch(x: number, from: number, to: number, size: number, startsAt: number) {
  const r = 8;
  const turn = Math.max(startsAt, x - size / 2 - r - 2);
  const side = to > from ? -r : r;
  return `M${turn},${from} V${to + side} Q${turn},${to} ${turn + r},${to} H${x}`;
}

type DayLineProps = { events: DayEvent[]; range: DayRange; now: number | null; here: boolean };

// One child's day, left to right on the room's time axis.
export function DayLine({ events, range, now, here }: DayLineProps) {
  const [ref, width] = useWidth<HTMLSpanElement>();
  const size = nodeSize(width);
  const placed = width ? layOut(events, range, width, size) : [];
  const step = size + 6;
  const above = placed.some((p) => p.lane < 0) ? step : 0;
  const below = placed.some((p) => p.lane > 0) ? step : 0;
  const pad = size / 2 + 4;
  const middle = pad + above;
  const height = middle + below + pad;
  const at = (time: string | number) => place(minuteOfDay(time), range, width, size);
  const nowX = now && minuteOfDay(now) >= range.start && minuteOfDay(now) <= range.end ? at(now) : null;

  const onLine = placed.filter((p) => p.lane === 0).map((p) => p.x);
  const from = Math.min(...onLine);
  const to = here && nowX !== null ? nowX : Math.max(...onLine);

  return (
    <span ref={ref} className="relative block w-full" style={{ minHeight: Math.max(48, height) }}>
      {nowX !== null && <span aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-secondary" style={{ left: nowX }} />}
      {width > 0 && placed.length > 0 && (
        <span className="absolute inset-x-0 top-1/2 block -translate-y-1/2" style={{ height }}>
          <svg aria-hidden width={width} height={height} className="absolute inset-0 fill-none stroke-2 [&_path]:stroke-current">
            <path d={`M${from},${middle} H${to}`} className="text-line-day" />
            {placed
              .filter((p) => p.event.kind === "nap")
              .map(({ event }) => {
                const end = event.until ?? now;
                return (
                  end && (
                    <path
                      key={event.id}
                      d={`M${at(event.at)},${middle} H${Math.max(at(event.at), at(end) - 5)}`}
                      className={cn(MOMENTS.nap.tone, "[stroke-linecap:round]")}
                      style={{ strokeWidth: 10 }}
                    />
                  )
                );
              })}
            {placed
              .filter((p) => p.lane !== 0)
              .map(({ event, x, lane }) => (
                <path key={event.id} d={branch(x, middle, middle + lane * step, size, from)} className={MOMENTS[event.kind].tone} />
              ))}
          </svg>
          {placed.map(({ event, x, lane }) => (
            <MomentNode
              key={event.id}
              kind={event.kind}
              size={size}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: x, top: middle + lane * step }}
            />
          ))}
        </span>
      )}
    </span>
  );
}

const hourLabel = (minute: number) => {
  const h = (minute / HOUR) % 24;
  return `${h % 12 || 12} ${h < 12 ? "a.m." : "p.m."}`;
};

// The hours along the top of a room, and where the day has got to.
export function DayAxis({ range, now }: { range: DayRange; now: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const size = nodeSize(width);
  const hours = (range.end - range.start) / HOUR;
  const every = width ? Math.max(1, Math.ceil(hours / Math.floor(width / 60))) : 1;
  const minute = now === null ? null : minuteOfDay(now);
  const showNow = minute !== null && minute >= range.start && minute <= range.end;
  const nowX = showNow ? place(minute, range, width, size) : null;

  return (
    <div ref={ref} aria-hidden className="relative h-8 w-full text-[0.8125rem] tabular-nums text-muted-foreground">
      {width > 0 &&
        Array.from({ length: hours + 1 }, (_, i) => i)
          .filter((i) => i % every === 0)
          .map((i) => {
            const x = place(range.start + i * HOUR, range, width, size);
            const hidden = nowX !== null && Math.abs(nowX - x) < 44;
            return (
              !hidden && (
                <span
                  key={i}
                  className={cn("absolute top-1.5 whitespace-nowrap", i === 0 ? "left-0" : i === hours ? "right-0" : "-translate-x-1/2")}
                  style={i === 0 || i === hours ? undefined : { left: x }}
                >
                  {hourLabel(range.start + i * HOUR)}
                </span>
              )
            );
          })}
      {nowX !== null && (
        <span
          className="absolute bottom-0 top-0.5 flex -translate-x-1/2 items-center whitespace-nowrap rounded-md bg-secondary px-2 font-semibold text-secondary-foreground"
          style={{ left: Math.min(width - 24, Math.max(24, nowX)) }}
        >
          Now
        </span>
      )}
    </div>
  );
}

// "Lunch, ate all", "Nap, 1 h 20 min", and so on, with its time.
export function napLength(from: string, to: string | number) {
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  return [h && `${h} h`, (minutes % 60 || !h) && `${minutes % 60} min`].filter(Boolean).join(" ");
}

export function momentTitle(e: DayEvent) {
  if (e.kind !== "nap") return e.title;
  return e.until ? `Nap, ${napLength(e.at, e.until)}` : "Asleep";
}

export function momentTime(e: DayEvent) {
  if (e.kind !== "nap") return formatTime(e.at);
  return e.until ? `${formatTime(e.at)} to ${formatTime(e.until)}` : `since ${formatTime(e.at)}`;
}
