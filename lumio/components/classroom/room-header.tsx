"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, LogIn, LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { joinRoom, leaveRoom } from "@/app/(app)/classroom/actions";

type Props = {
  rooms: { id: string; name: string }[];
  roomId: string;
  maxRatio: number;
  present: number;
  staff: number;
  inThisRoom: boolean;
};

export function RoomHeader({ rooms, roomId, maxRatio, present, staff, inThisRoom }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const ok = present <= staff * maxRatio;

  const toggle = () =>
    start(async () => {
      const r = inThisRoom ? await leaveRoom() : await joinRoom(roomId);
      if (r.error) toast.error(r.error);
    });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select value={roomId} onValueChange={(id) => router.push(`/classroom?room=${id}`)}>
        <SelectTrigger className="w-auto min-w-48 text-base font-semibold">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {rooms.map((r) => (
            <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Live ratio: red when there are more children than staff allow */}
      <div
        className={cn(
          "flex h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium",
          ok ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
        )}
      >
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
        <span>{present} children</span>
        <span className="opacity-40">·</span>
        <Users className="h-4 w-4" />
        <span>{staff} staff</span>
        <span className="opacity-40">·</span>
        <span>1:{maxRatio}</span>
      </div>

      <Button variant={inThisRoom ? "outline" : "default"} onClick={toggle} disabled={pending} className="ml-auto h-11">
        {inThisRoom ? <LogOut /> : <LogIn />}
        {inThisRoom ? "Leave room" : "I'm in this room"}
      </Button>
    </div>
  );
}
