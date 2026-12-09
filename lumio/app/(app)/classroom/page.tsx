import { Card, CardContent } from "@/components/ui/card";
import { RoomHeader } from "@/components/classroom/room-header";
import { Roster, type RosterChild } from "@/components/classroom/roster";
import { createClient, getProfile } from "@/utils/supabase/server";
import { getActiveLocation } from "@/lib/location";
import { torontoToday } from "@/lib/dates";

export const metadata = { title: "Classroom · Lumio" };

function Notice({ text }: { text: string }) {
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardContent className="p-8 text-muted-foreground">{text}</CardContent>
    </Card>
  );
}

export default async function ClassroomPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const profile = await getProfile();
  if (!profile) return null;
  const locationId = await getActiveLocation(profile);
  if (!locationId) return <Notice text="Pick a location at the top." />;

  const supabase = await createClient();
  const today = torontoToday();

  const [{ data: rooms }, { data: myShift }] = await Promise.all([
    supabase.from("classrooms").select("id, name, max_ratio").eq("location_id", locationId).order("name"),
    supabase.from("staff_shifts").select("id, classroom_id").eq("profile_id", profile.id).is("ended_at", null).maybeSingle(),
  ]);
  if (!rooms?.length) return <Notice text="No rooms set up yet." />;

  const { room: roomParam } = await searchParams;
  const room =
    rooms.find((r) => r.id === roomParam) ??
    rooms.find((r) => r.id === myShift?.classroom_id) ??
    rooms[0];

  const { data: kids } = await supabase
    .from("children")
    .select("id, first_name, last_name, allergies, location_id")
    .eq("classroom_id", room.id)
    .eq("is_active", true)
    .order("first_name");
  const ids = (kids ?? []).map((k) => k.id);

  const since = new Date(Date.now() - 18 * 3600 * 1000).toISOString();
  const [{ data: logs }, { data: shifts }, { data: naps }] = await Promise.all([
    supabase.from("attendance_logs").select("child_id, status, check_in_at, check_out_at").in("child_id", ids).eq("date", today),
    supabase.from("staff_shifts").select("id").eq("classroom_id", room.id).is("ended_at", null),
    supabase.from("daily_activities").select("id, child_id, details").in("child_id", ids).eq("activity_type", "nap").gte("logged_at", since),
  ]);

  const children: RosterChild[] = (kids ?? []).map((k) => {
    const log = logs?.find((l) => l.child_id === k.id);
    const nap = naps?.find((n) => n.child_id === k.id && !(n.details as { end?: string }).end);
    return {
      ...k,
      status: log?.status ?? null,
      checkInAt: log?.check_in_at ?? null,
      checkOutAt: log?.check_out_at ?? null,
      openNap: nap ? { id: nap.id, start: (nap.details as { start: string }).start } : null,
    };
  });

  const present = children.filter((c) => c.status === "present").length;

  return (
    <div className="flex flex-col gap-6">
      <RoomHeader
        rooms={rooms}
        roomId={room.id}
        maxRatio={room.max_ratio}
        present={present}
        staff={shifts?.length ?? 0}
        inThisRoom={myShift?.classroom_id === room.id}
      />
      <Roster classroomId={room.id} kids={children} />
    </div>
  );
}
