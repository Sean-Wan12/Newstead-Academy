"use client";

import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { momentTime, momentTitle, useNow } from "@/components/day-line";
import { MOMENTS, MomentNode } from "@/components/moment";
import { Segmented } from "@/components/ui/segmented";
import { formatTime, formatToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { DayEvent } from "@/lib/day";
import type { Enums } from "@/types/database";

export type FamilyChild = {
  id: string;
  firstName: string;
  lastName: string;
  room: string | null;
  status: Enums<"attendance_status"> | null;
  events: DayEvent[];
};

export function FamilyDay({ kids }: { kids: FamilyChild[] }) {
  const now = useNow();
  const [chosen, setChosen] = useState(kids[0]?.id);

  if (!kids.length) {
    return (
      <EmptyState
        title="No children linked yet"
        text="Your centre links your account to your child. Once they do, the day shows up here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Today</h1>
      {kids.length > 1 && (
        <Segmented
          label="Child"
          className="lg:hidden"
          options={kids.map((k) => ({ value: k.id, label: k.firstName }))}
          value={chosen}
          onValueChange={setChosen}
        />
      )}
      <div className={cn("grid", kids.length > 1 && "lg:grid-cols-2 lg:gap-y-16")}>
        {kids.map((k) => (
          <section
            key={k.id}
            aria-labelledby={`child-${k.id}`}
            className={cn(
              k.id !== chosen && "hidden lg:block",
              kids.length > 1 && "lg:odd:pr-12 lg:even:border-l lg:even:pl-12"
            )}
          >
            <ChildDay child={k} now={now} />
          </section>
        ))}
      </div>
    </div>
  );
}

function headline(child: FamilyChild) {
  const { firstName, status, events } = child;
  if (status === "present") {
    return events.some((e) => e.kind === "nap" && !e.until) ? `${firstName} is asleep` : `${firstName} is at Newstead`;
  }
  if (status === "checked_out") return `${firstName} has gone home`;
  if (status === "absent") return `${firstName} is away today`;
  return `${firstName} isn't in yet`;
}

function ChildDay({ child, now }: { child: FamilyChild; now: number | null }) {
  const { events } = child;
  const here = child.status === "present";

  return (
    <>
      <h2 id={`child-${child.id}`} className="headline">{headline(child)}</h2>
      <p className="mt-2.5 text-lg text-muted-foreground">
        {child.room && `${child.room}, `}
        {formatToday()}
      </p>

      {events.length === 0 ? (
        <p className="mt-8 max-w-md text-lg">The day starts here at check-in. Meals, naps, photos and notes follow as they happen.</p>
      ) : (
        <ol className="mt-9">
          {events.map((e, i) => (
            <Moment key={e.id} event={e} child={child} now={now} first={i === 0} last={i === events.length - 1 && !here} />
          ))}
          {here && now && (
            <li className="relative flex min-h-8 items-center pl-12">
              <span aria-hidden className="absolute left-[15px] top-0 h-1/2 w-0.5 bg-primary" />
              <span aria-hidden className="absolute left-[9px] size-3.5 rounded-full bg-secondary" />
              <span className="font-medium">Now, {formatTime(new Date(now).toISOString())}</span>
            </li>
          )}
        </ol>
      )}
    </>
  );
}

const TRUNK = "absolute left-[15px] w-0.5 bg-primary";
const minutes = (a: string, b: string | number) => (new Date(b).getTime() - new Date(a).getTime()) / 60_000;

type MomentProps = { event: DayEvent; child: FamilyChild; now: number | null; first: boolean; last: boolean };

// The day runs down the left. Check-in and check-out sit on it; everything else branches off.
function Moment({ event: e, child, now, first, last }: MomentProps) {
  const end = e.kind === "in" || e.kind === "out";
  const nap = e.kind === "nap";
  const { tone } = MOMENTS[e.kind];
  // A nap takes up more of the page the longer it lasts.
  const napHeight = nap ? Math.min(220, Math.max(104, minutes(e.at, e.until ?? now ?? e.at) * 1.1)) : undefined;

  return (
    <li className={cn("relative pb-7", end ? "pl-12" : "pl-[5.5rem]")} style={{ minHeight: napHeight }}>
      <span aria-hidden className={cn(TRUNK, first ? "top-4" : "top-0", last ? "h-4" : "bottom-0")} />
      {!end && (
        <svg aria-hidden width="40" height="26" className={cn("absolute left-0 -top-2 fill-none stroke-2", tone)}>
          <path d="M16 0V12Q16 24 28 24H40" className="stroke-current" />
        </svg>
      )}
      {nap && (
        <span aria-hidden className={cn("absolute bottom-7 left-[51px] top-4 w-2.5 rounded-full bg-current", tone)} />
      )}
      {nap && e.until && (
        <svg aria-hidden width="58" height="36" className={cn("absolute bottom-0 left-0 fill-none stroke-2", tone)}>
          <path d="M56 0V6Q56 18 44 18H28Q16 18 16 30V36" className="stroke-current" />
        </svg>
      )}
      <MomentNode kind={e.kind} className={cn("absolute top-0", end ? "left-0" : "left-10")} />

      <div className="flex min-h-8 flex-wrap items-baseline justify-between gap-x-4 pt-0.5">
        <p className="text-lg font-semibold leading-snug tracking-[-0.015em]">{momentTitle(e)}</p>
        <p className="tabular-nums text-muted-foreground">{momentTime(e)}</p>
      </div>
      {e.note && <p className="max-w-prose leading-relaxed [overflow-wrap:anywhere]">{e.note}</p>}
      {e.photoUrl && (
        <a href={e.photoUrl} target="_blank" rel="noopener" className="mt-2 block max-w-sm rounded-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={e.photoUrl} alt={e.note ?? `${child.firstName} at ${formatTime(e.at)}`} loading="lazy" className="w-full rounded-media bg-muted" />
          <span className="sr-only">Open full size in a new tab</span>
        </a>
      )}
    </li>
  );
}
