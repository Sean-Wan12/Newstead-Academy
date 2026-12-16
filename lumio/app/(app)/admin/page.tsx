import type { Metadata } from "next";
import { Overview, type CentreSummary } from "@/components/admin/overview";
import { inCentreOrder } from "@/components/centre-name";
import { createClient, getProfile } from "@/utils/supabase/server";
import { getActiveLocation } from "@/lib/location";
import { inAgeOrder } from "@/lib/rooms";
import { torontoToday } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Overview",
  description: "Who is in each room right now, and whether every room is within ratio.",
};

export default async function AdminPage() {
  const profile = await getProfile();
  if (!profile) return null;
  const active = await getActiveLocation(profile);

  const supabase = await createClient();
  // RLS limits every query to the centres this person may see.
  const [locations, rooms, children, logs, shifts] = await Promise.all([
    supabase.from("locations").select("id, name").order("name"),
    supabase.from("classrooms").select("id, name, age_group, max_ratio, location_id").order("name"),
    supabase.from("children").select("id, classroom_id").eq("is_active", true),
    supabase.from("attendance_logs").select("child_id, classroom_id").eq("date", torontoToday()).eq("status", "present"),
    supabase.from("staff_shifts").select("id, classroom_id").is("ended_at", null),
  ]);
  const failed = [locations, rooms, children, logs, shifts].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);

  const centres: CentreSummary[] = (locations.data ?? [])
    .filter((l) => !active || l.id === active)
    .map((l) => ({
      id: l.id,
      name: l.name,
      rooms: inAgeOrder(rooms.data ?? [])
        .filter((r) => r.location_id === l.id)
        .map((r) => ({
          id: r.id,
          name: r.name,
          ageGroup: r.age_group,
          maxRatio: r.max_ratio,
          enrolled: (children.data ?? []).filter((c) => c.classroom_id === r.id).length,
          present: (logs.data ?? []).filter((a) => a.classroom_id === r.id).length,
          staff: (shifts.data ?? []).filter((s) => s.classroom_id === r.id).length,
        })),
    }));

  return <Overview centres={centres} locations={profile.role === "admin" ? inCentreOrder(locations.data ?? []) : []} active={active} />;
}
