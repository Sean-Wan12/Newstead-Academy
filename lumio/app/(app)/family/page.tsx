import type { Metadata } from "next";
import { FamilyDay, type FamilyChild } from "@/components/family/family-day";
import { createClient, getProfile } from "@/utils/supabase/server";
import { torontoDayStart, torontoToday } from "@/lib/dates";
import { buildDay } from "@/lib/day";

export const metadata: Metadata = {
  title: "Today",
  description: "Your child's day at Newstead Academy: arrival, meals, naps, photos and notes.",
};

export default async function FamilyPage() {
  const profile = await getProfile();
  if (!profile) return null;

  const supabase = await createClient();
  // RLS returns only the children linked to this parent.
  const { data: kids, error } = await supabase
    .from("children")
    .select("id, first_name, last_name, classroom_id")
    .eq("is_active", true)
    .order("first_name");
  if (error) throw new Error(error.message);
  const ids = kids.map((k) => k.id);

  const [rooms, logs, activities] = await Promise.all([
    supabase.from("classrooms").select("id, name"),
    supabase.from("attendance_logs").select("child_id, status, check_in_at, check_out_at").in("child_id", ids).eq("date", torontoToday()),
    supabase
      .from("daily_activities")
      .select("id, child_id, activity_type, details, notes, logged_at, media_urls")
      .in("child_id", ids)
      .gte("logged_at", torontoDayStart())
      .order("logged_at"),
  ]);
  const failed = rooms.error ?? logs.error ?? activities.error;
  if (failed) throw new Error(failed.message);

  // Photos live in a private bucket: each gets a link that expires after an hour.
  const paths = (activities.data ?? []).flatMap((a) => a.media_urls);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("child-media").createSignedUrls(paths, 3600);
    signed?.forEach((s) => s.path && s.signedUrl && urls.set(s.path, s.signedUrl));
  }

  const children: FamilyChild[] = kids.map((k) => {
    const log = logs.data?.find((l) => l.child_id === k.id);
    return {
      id: k.id,
      firstName: k.first_name,
      lastName: k.last_name,
      room: rooms.data?.find((r) => r.id === k.classroom_id)?.name ?? null,
      status: log?.status ?? null,
      events: buildDay(log, (activities.data ?? []).filter((a) => a.child_id === k.id), urls),
    };
  });

  return <FamilyDay kids={children} />;
}
