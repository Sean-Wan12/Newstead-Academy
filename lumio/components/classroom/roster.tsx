"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Moon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatTime, initials } from "@/lib/dates";
import { checkIn, checkOut } from "@/app/(app)/classroom/actions";
import { ActivityDialog } from "./activity-dialog";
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
  openNap: { id: string; start: string } | null;
};

export function Roster({ classroomId, kids }: { classroomId: string; kids: RosterChild[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = kids.find((k) => k.id === openId) ?? null;

  if (!kids.length) {
    return <p className="py-16 text-center text-muted-foreground">No children in this room.</p>;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {kids.map((k) => (
          <ChildCard key={k.id} child={k} classroomId={classroomId} onOpen={() => setOpenId(k.id)} />
        ))}
      </div>
      {open && (
        <ActivityDialog child={open} classroomId={classroomId} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}

function ChildCard({ child, classroomId, onOpen }: { child: RosterChild; classroomId: string; onOpen: () => void }) {
  const [pending, start] = useTransition();
  const isIn = child.status === "present";

  const status = isIn
    ? `In ${formatTime(child.checkInAt)}`
    : child.status === "checked_out"
      ? `Out ${formatTime(child.checkOutAt)}`
      : "Not in";

  const act = () =>
    start(async () => {
      const r = isIn ? await checkOut(child.id) : await checkIn(child.id, classroomId);
      if (r.error) toast.error(r.error);
      else toast.success(`${child.first_name} ${isIn ? "checked out" : "checked in"}`);
    });

  return (
    <Card
      className={cn(
        "flex flex-col gap-4 p-4 transition-colors",
        isIn ? "cursor-pointer border-primary/30 hover:bg-accent/40" : "opacity-80"
      )}
      onClick={isIn ? onOpen : undefined}
      role={isIn ? "button" : undefined}
      aria-label={isIn ? `Log activity for ${child.first_name}` : undefined}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            isIn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
          )}
        >
          {initials(child.first_name, child.last_name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{child.first_name} {child.last_name[0]}.</p>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            {child.openNap && <Moon className="h-3.5 w-3.5" />}
            {child.openNap ? "Napping" : status}
          </p>
        </div>
      </div>

      {child.allergies && (
        <Badge variant="destructive" className="w-fit">{child.allergies}</Badge>
      )}

      <Button
        variant={isIn ? "outline" : "default"}
        className="mt-auto h-11 w-full"
        disabled={pending}
        onClick={(e) => {
          e.stopPropagation();
          act();
        }}
      >
        {isIn ? "Check out" : "Check in"}
      </Button>
    </Card>
  );
}
