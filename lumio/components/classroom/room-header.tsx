"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleCheck, List as ListIcon, NotebookPen, TriangleAlert, UserRoundCheck } from "lucide-react";
import { useHere } from "@/components/link-tabs";
import { Pill, segmentClass, trayClass } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { children, ratioState } from "@/components/ratio";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { joinRoom, leaveRoom } from "@/app/(app)/classroom/actions";

type Room = { id: string; name: string };
type Props = {
  room: Room;
  centre: string | null;
  maxRatio: number;
  present: number;
  staff: number;
  inThisRoom: boolean;
};

export function RoomHeader({ room, centre, maxRatio, present, staff, inThisRoom }: Props) {
  const { over, text } = ratioState({ present, staff, maxRatio });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div>
          <h1>{room.name}</h1>
          {centre && <p className="mt-1.5 text-lg text-muted-foreground">{centre}</p>}
        </div>
        <InRoomSwitch room={room} inThisRoom={inThisRoom} />
      </div>

      <div
        role="status"
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-1 text-lg",
          over && "rounded-control bg-destructive px-4 py-3.5 text-destructive-foreground"
        )}
      >
        <p className={cn("flex items-center gap-2.5 font-semibold", !over && "text-primary-deep")}>
          {over ? <TriangleAlert className="size-6" /> : <CircleCheck className="size-6" />}
          {text}
        </p>
        <p className={over ? "" : "text-muted-foreground"}>
          {children(present)} with {staff} staff. Each staff member can have up to {maxRatio}.
        </p>
      </div>

      <RoomTabs roomId={room.id} />
    </div>
  );
}

// On while this person is counted as staff here. Moves at once, and goes back if it didn't save.
function InRoomSwitch({ room, inThisRoom }: { room: Room; inThisRoom: boolean }) {
  const [on, setOn] = useState(inThisRoom);
  const { pending, run } = useAction();

  useEffect(() => {
    if (!pending) setOn(inThisRoom);
  }, [pending, inThisRoom, room.id]);

  return (
    <Switch
      checked={on}
      aria-busy={pending}
      onCheckedChange={(next) => {
        if (pending) return;
        setOn(next);
        if (next) run(() => joinRoom(room.id), `You're now in ${room.name}`);
        else run(() => leaveRoom(), `You've left ${room.name}`);
      }}
    >
      I&apos;m in this room
    </Switch>
  );
}

const PAGES = [
  { path: "", label: "Attendance", Icon: UserRoundCheck },
  { path: "/day", label: "Daily log", Icon: NotebookPen },
  { path: "/list", label: "Class list", Icon: ListIcon },
];

function RoomTabs({ roomId }: { roomId: string }) {
  const { path, here, press } = useHere();
  return (
    <nav aria-label="Room" data-tray className={cn(trayClass, "max-w-full self-start")}>
      <Pill />
      {PAGES.map(({ path: end, label, Icon }) => {
        const href = `/classroom/${roomId}${end}`;
        return (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            data-state={here === href ? "active" : "inactive"}
            onClick={press(href)}
            className={cn(segmentClass, "max-sm:px-2.5 max-sm:[&_svg]:hidden")}
          >
            <Icon />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
