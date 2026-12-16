"use client";

import Link from "next/link";
import { ChevronRight, CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { LocationSwitcher } from "@/components/location-switcher";
import { centreName, inCentreOrder } from "@/components/centre-name";
import { children, count, ratioState } from "@/components/ratio";
import { cn } from "@/lib/utils";

export type RoomSummary = {
  id: string;
  name: string;
  ageGroup: string;
  maxRatio: number;
  enrolled: number;
  present: number;
  staff: number;
};

export type CentreSummary = { id: string; name: string; rooms: RoomSummary[] };

// Both centres can have a "Toddler 1", so a single room is named with its centre when both are showing.
function headline(centres: CentreSummary[]) {
  const rooms = centres.flatMap((c) => c.rooms);
  const over = rooms.filter((r) => ratioState(r).over);
  if (over.length === 1) {
    const centre = centres.find((c) => c.rooms.includes(over[0]))!;
    return `${over[0].name}${centres.length > 1 ? ` in ${centreName(centre.name)}` : ""} is over ratio`;
  }
  if (over.length) return `${over.length} of ${rooms.length} rooms are over ratio`;
  return rooms.length === 1 ? `${rooms[0].name} is within ratio` : `All ${rooms.length} rooms are within ratio`;
}

const total = (rooms: RoomSummary[], key: "present" | "enrolled" | "staff") => rooms.reduce((n, r) => n + r[key], 0);

type Props = {
  centres: CentreSummary[];
  // Given to people who can see more than one centre, so they can narrow the page to one.
  locations: { id: string; name: string }[];
  active: string | null;
};

export function Overview({ centres, locations, active }: Props) {
  const rooms = centres.flatMap((c) => c.rooms);
  if (!rooms.length) return <EmptyState title="No rooms yet" text="Rooms appear here once a centre has classrooms set up." />;

  const anyOver = rooms.some((r) => ratioState(r).over);

  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      {locations.length > 1 && <LocationSwitcher locations={locations} active={active} className="self-start" itemClassName="max-sm:px-3" />}
      <div>
        <h1 className={cn("flex items-start gap-3 sm:gap-4", anyOver && "text-destructive")}>
          {anyOver ? (
            <TriangleAlert className="mt-[0.1em] size-[0.95em]" strokeWidth={2} />
          ) : (
            <CircleCheck className="mt-[0.1em] size-[0.95em] text-primary" strokeWidth={2} />
          )}
          {headline(centres)}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          {children(total(rooms, "present"))} here with {total(rooms, "staff")} staff right now.
        </p>
      </div>

      <div className={cn("grid gap-12", centres.length > 1 && "xl:grid-cols-2 xl:gap-0")}>
        {inCentreOrder(centres).map((c) => (
          <section
            key={c.id}
            aria-labelledby={`centre-${c.id}`}
            className={cn(centres.length > 1 && "xl:px-10 xl:first:pl-0 xl:last:pr-0 xl:[&:not(:first-child)]:border-l")}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-3">
              <h2 id={`centre-${c.id}`}>{centreName(c.name)}</h2>
              <p className="text-muted-foreground">
                {total(c.rooms, "present")} of {total(c.rooms, "enrolled")} children here
              </p>
            </div>
            <ul>
              {c.rooms.map((r) => (
                <RoomRow key={r.id} room={r} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function RoomRow({ room }: { room: RoomSummary }) {
  const { over, text, spare } = ratioState(room);
  const Icon = over ? TriangleAlert : room.present ? CircleCheck : CircleDashed;

  return (
    <li className="border-b">
      <Link
        href={`/classroom/${room.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 rounded-control py-4 transition-colors hover:bg-muted/60"
      >
        <span className="min-w-0">
          <span className="block text-lg font-semibold tracking-[-0.015em]">{room.name}</span>
          <span className={cn("flex items-start gap-1.5 text-[0.9375rem] leading-snug", over ? "font-semibold text-destructive" : room.present ? "text-primary-deep" : "text-muted-foreground")}>
            <Icon className="mt-0.5 size-4" />
            {over || !room.present ? text : `${text}, ${spare}`}
          </span>
        </span>
        <span className="flex items-center gap-3 text-right">
          <span className="text-[0.9375rem] leading-snug tabular-nums">
            <span className="block">{room.present} of {count(room.enrolled, "child", "children")}</span>
            <span className="block text-muted-foreground">{room.staff} staff</span>
          </span>
          <ChevronRight className="text-muted-foreground" />
        </span>
        <SpaceLine room={room} />
      </Link>
    </li>
  );
}

// How close a room is to its limit: the line fills with the children here, the gate is how many its staff can take.
function SpaceLine({ room }: { room: RoomSummary }) {
  const limit = room.staff * room.maxRatio;
  if (!limit && !room.present) return null;
  const scale = Math.max(room.enrolled, limit, room.present, 1);
  const at = (n: number) => `${(n / scale) * 100}%`;
  const within = Math.min(room.present, limit);

  return (
    <span aria-hidden className="relative col-span-2 block h-4">
      <span className="absolute inset-x-0 top-[7px] h-0.5 bg-border" />
      <span className="absolute left-0 top-[7px] h-0.5 bg-primary" style={{ width: at(within) }} />
      {room.present > limit && (
        <span className="absolute top-[5px] h-1.5 rounded-full bg-destructive" style={{ left: at(limit), width: at(room.present - limit) }} />
      )}
      <span className="absolute top-0 h-4 w-0.5 bg-foreground" style={{ left: `calc(${at(limit)} - ${limit === scale ? 2 : 0}px)` }} />
    </span>
  );
}
