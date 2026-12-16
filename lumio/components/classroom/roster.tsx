"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2, Moon, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { DayAxis, DayLine, dayRange, momentTime, momentTitle, useNow, type DayRange } from "@/components/day-line";
import { MomentNode } from "@/components/moment";
import { ActivityDialog } from "@/components/classroom/activity-dialog";
import { checkIn, checkOut } from "@/app/(app)/classroom/actions";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/dates";
import type { DayEvent } from "@/lib/day";
import type { Enums } from "@/types/database";

export type RosterChild = {
  id: string;
  first_name: string;
  last_name: string;
  allergies: string | null;
  location_id: string;
  status: Enums<"attendance_status"> | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  events: DayEvent[];
  openNap: { id: string; start: string } | null;
};

// Name, day line and buttons side by side when there's room; the line gets its own full-width row when there isn't.
const rowGrid = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 min-[1400px]:grid-cols-[15rem_minmax(0,1fr)_6rem] min-[1400px]:gap-x-6";
const lineCell = "col-span-2 min-[1400px]:col-span-1 min-[1400px]:col-start-2 min-[1400px]:row-start-1";

type ListProps = { classroomId: string; kids: RosterChild[] };

const nobody = <EmptyState title="No children in this room" text="Children appear here once they're enrolled in it." />;

const split = (kids: RosterChild[]) => ({
  here: kids.filter((k) => k.status === "present"),
  gone: kids.filter((k) => k.status === "checked_out"),
  waiting: kids.filter((k) => k.status !== "present" && k.status !== "checked_out"),
});

function statusOf(k: RosterChild) {
  if (k.status === "present") return k.openNap ? `Asleep since ${formatTime(k.openNap.start)}` : `In since ${formatTime(k.checkInAt)}`;
  if (k.status === "checked_out") return `Went home at ${formatTime(k.checkOutAt)}`;
  return k.status === "absent" ? "Marked away today" : undefined;
}

// Who's in, who isn't. Children still to arrive come first.
export function Attendance({ classroomId, kids }: ListProps) {
  if (!kids.length) return nobody;
  const { waiting, here, gone } = split(kids);

  return (
    <div className="flex flex-col gap-10">
      {[
        { title: "Not in yet", list: waiting },
        { title: "Here now", list: here },
        { title: "Gone home", list: gone },
      ]
        .filter((g) => g.list.length > 0)
        .map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2>{g.title}, {g.list.length}</h2>
            <ul className="mt-1 grid lg:grid-cols-2 lg:gap-x-10">
              {g.list.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-4 border-b py-3">
                  <Who child={k} status={statusOf(k)} asleep={k.status === "present" && !!k.openNap} />
                  <AttendanceButton child={k} classroomId={classroomId} />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

// Each child's day so far, with a button to add to it.
export function DayLog({ classroomId, kids }: ListProps) {
  const now = useNow();
  const [openId, setOpenId] = useState<string | null>(null);
  if (!kids.length) return nobody;

  const open = kids.find((k) => k.id === openId);
  const { here, gone } = split(kids);
  if (!here.length && !gone.length) {
    return (
      <div className="max-w-xl">
        <h2>Nobody&apos;s in yet</h2>
        <p className="mt-2 text-lg text-muted-foreground">Check children in under Attendance, then log their meals, naps and notes here.</p>
        <Button asChild className="mt-5">
          <Link href={`/classroom/${classroomId}`}>Go to attendance</Link>
        </Button>
      </div>
    );
  }
  const range = dayRange(kids.map((k) => k.events), now, here.length > 0);

  return (
    <div>
      <div className="sticky top-header z-20 border-b bg-background pt-2 md:top-0">
        <div className={rowGrid}>
          <div className={cn(lineCell, "pr-8")}>
            <DayAxis range={range} now={now} />
          </div>
        </div>
      </div>
      {here.length > 0 && (
        <section aria-label="Here now">
          <h2 className="pt-6">Here now, {here.length}</h2>
          <ul>
            {here.map((k) => (
              <ChildRow key={k.id} child={k} range={range} now={now} onLog={() => setOpenId(k.id)} />
            ))}
          </ul>
        </section>
      )}
      {gone.length > 0 && (
        <section aria-label="Gone home">
          <h2 className="pt-8">Gone home, {gone.length}</h2>
          <ul>
            {gone.map((k) => (
              <ChildRow key={k.id} child={k} range={range} now={now} />
            ))}
          </ul>
        </section>
      )}
      {open && <ActivityDialog key={open.id} child={open} classroomId={classroomId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

const shortName = (c: RosterChild) => `${c.first_name} ${c.last_name[0] ?? ""}.`;

function Who({ child, status, asleep }: { child: RosterChild; status?: string; asleep?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-lg font-semibold leading-snug tracking-[-0.015em] [overflow-wrap:anywhere]">
        <Link href={`/children/${child.id}`} className="rounded-control underline-offset-4 hover:underline">{shortName(child)}</Link>
      </p>
      {status && (
        <p className={cn("flex items-center gap-1.5 text-[0.9375rem]", asleep ? "text-line-nap" : "text-muted-foreground")}>
          {asleep && <Moon className="size-4" />}
          {status}
        </p>
      )}
      {child.allergies && (
        <p className="mt-0.5 flex items-start gap-1.5 text-[0.9375rem] font-semibold leading-snug text-destructive">
          <TriangleAlert className="mt-px size-4" />
          <span className="[overflow-wrap:anywhere]">Allergies: {child.allergies}</span>
        </p>
      )}
    </div>
  );
}

function AttendanceButton({ child, classroomId }: { child: RosterChild; classroomId: string }) {
  const { pending, run } = useAction();
  const here = child.status === "present";
  const label = here ? "Check out" : child.status === "checked_out" ? "Check back in" : "Check in";

  return (
    <Button
      variant={here || child.status === "checked_out" ? "outline" : "default"}
      disabled={pending}
      aria-label={`${label}, ${child.first_name}`}
      onClick={() =>
        here
          ? run(() => checkOut(child.id), `${child.first_name} is checked out`)
          : run(() => checkIn(child.id, classroomId), `${child.first_name} is checked in`)
      }
    >
      {pending && <Loader2 className="animate-spin" />}
      {label}
    </Button>
  );
}

type RowProps = { child: RosterChild; range: DayRange; now: number | null; onLog?: () => void };

function ChildRow({ child, range, now, onLog }: RowProps) {
  const [unfolded, setUnfolded] = useState(false);
  const listId = useId();
  const here = child.status === "present";

  return (
    <li className={cn(rowGrid, "items-center border-b py-4")}>
      <Who child={child} status={statusOf(child)} asleep={here && !!child.openNap} />

      <div className="flex items-center justify-end min-[1400px]:col-start-3 min-[1400px]:row-start-1">
        {onLog && (
          <Button variant="outline" onClick={onLog} aria-label={`Log for ${child.first_name}`}>
            <Plus className="text-primary" />
            Log
          </Button>
        )}
      </div>

      <button
        type="button"
        aria-expanded={unfolded}
        aria-controls={listId}
        aria-label={`${child.first_name}'s day`}
        onClick={() => setUnfolded(!unfolded)}
        className={cn(lineCell, "flex items-stretch gap-2 rounded-control max-[1399px]:mt-2 hover:bg-muted/60")}
      >
        <DayLine events={child.events} range={range} now={now} here={here} />
        <ChevronDown className={cn("self-center text-muted-foreground transition-transform duration-200", unfolded && "rotate-180")} />
      </button>

      <ol
        id={listId}
        className={cn("col-span-full gap-x-8 gap-y-3 pb-3 pt-4 sm:grid-cols-2 lg:grid-cols-3 min-[1400px]:pb-5 min-[1400px]:pl-[16.5rem]", unfolded ? "grid" : "hidden")}
      >
        {child.events.map((e) => (
          <li key={e.id} className="flex items-start gap-3">
            <MomentNode kind={e.kind} size={28} />
            <div className="min-w-0 text-[0.9375rem] leading-snug">
              <p className="font-medium">{momentTitle(e)}</p>
              <p className="text-muted-foreground">{momentTime(e)}</p>
              {e.note && <p className="mt-0.5 [overflow-wrap:anywhere]">{e.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </li>
  );
}
