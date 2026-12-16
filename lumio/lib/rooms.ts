import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { RosterChild } from "@/components/classroom/roster";
import { createClient, getProfile } from "@/utils/supabase/server";
import { isLocationId as isId } from "@/lib/location";
import { torontoDayStart, torontoToday } from "@/lib/dates";
import { buildDay } from "@/lib/day";

const AGE_ORDER = ["infant", "toddler", "preschool", "kindergarten"];
const ageRank = (group: string) => {
  const i = AGE_ORDER.findIndex((g) => group.toLowerCase().startsWith(g));
  return i < 0 ? AGE_ORDER.length : i;
};

// Youngest rooms first, then by name.
export function inAgeOrder<T extends { name: string; age_group: string }>(rooms: T[]) {
  return [...rooms].sort((a, b) => ageRank(a.age_group) - ageRank(b.age_group) || a.name.localeCompare(b.name, "en-CA", { numeric: true }));
}

// Every room this person may open. RLS decides which those are.
export const getRooms = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("classrooms").select("id, name, age_group, max_ratio, location_id");
  if (error) throw new Error(error.message);
  return inAgeOrder(data);
});

// The room this person is counted as staff in right now, if any.
export const getMyRoomId = cache(async () => {
  const profile = await getProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_shifts")
    .select("classroom_id")
    .eq("profile_id", profile.id)
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.classroom_id ?? null;
});

export const getRoom = cache(async (roomId: string) => {
  const room = isId(roomId) ? (await getRooms()).find((r) => r.id === roomId) : undefined;
  return room ?? notFound();
});

// One room's children and staff today. Shared by the room's pages, loaded once per request.
export const getRoomToday = cache(async (roomId: string) => {
  const room = await getRoom(roomId);
  const supabase = await createClient();
  const { data: kids, error } = await supabase
    .from("children")
    .select("id, first_name, last_name, allergies, location_id")
    .eq("classroom_id", room.id)
    .eq("is_active", true)
    .order("first_name");
  // Stop here rather than show an empty room or a wrong ratio.
  if (error) throw new Error(error.message);
  const ids = kids.map((k) => k.id);

  const since = new Date(Date.now() - 18 * 3600 * 1000).toISOString();
  const [logs, shifts, naps, activities] = await Promise.all([
    supabase.from("attendance_logs").select("child_id, status, check_in_at, check_out_at").in("child_id", ids).eq("date", torontoToday()),
    supabase.from("staff_shifts").select("id").eq("classroom_id", room.id).is("ended_at", null),
    supabase.from("daily_activities").select("id, child_id, details").in("child_id", ids).eq("activity_type", "nap").gte("logged_at", since),
    supabase
      .from("daily_activities")
      .select("id, child_id, activity_type, details, notes, logged_at, media_urls")
      .in("child_id", ids)
      .gte("logged_at", torontoDayStart())
      .order("logged_at"),
  ]);
  const failed = logs.error ?? shifts.error ?? naps.error ?? activities.error;
  if (failed) throw new Error(failed.message);

  const children: RosterChild[] = kids.map((k) => {
    const log = logs.data?.find((l) => l.child_id === k.id);
    const nap = naps.data?.find((n) => n.child_id === k.id && !(n.details as { end?: string }).end);
    return {
      ...k,
      status: log?.status ?? null,
      checkInAt: log?.check_in_at ?? null,
      checkOutAt: log?.check_out_at ?? null,
      events: buildDay(log, (activities.data ?? []).filter((a) => a.child_id === k.id)),
      openNap: nap ? { id: nap.id, start: (nap.details as { start: string }).start } : null,
    };
  });

  return { children, present: children.filter((c) => c.status === "present").length, staff: shifts.data?.length ?? 0 };
});
