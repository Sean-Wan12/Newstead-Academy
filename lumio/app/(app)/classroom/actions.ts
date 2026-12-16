"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { torontoToday } from "@/lib/dates";
import type { Enums, Json } from "@/types/database";

// Every action runs as the signed-in user, so RLS decides what's allowed.
// These return a short error string for the toast, or nothing on success.
type Result = { error?: string };

const SIGNED_OUT: Result = { error: "You've been signed out. Sign in again to save." };

async function session() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

function done(error?: { message: string } | null): Result {
  if (error) {
    console.error(error);
    return { error: "Couldn't save. Try again." };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function checkIn(childId: string, classroomId: string): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase } = s;
  const now = new Date().toISOString();
  const { data: existing } = await supabase
    .from("attendance_logs")
    .select("id, status")
    .eq("child_id", childId)
    .eq("date", torontoToday())
    .maybeSingle();

  if (existing?.status === "present") return done();
  if (existing) {
    const { error } = await supabase
      .from("attendance_logs")
      .update({ status: "present", check_in_at: now, check_out_at: null, classroom_id: classroomId })
      .eq("id", existing.id);
    return done(error);
  }
  const { error } = await supabase
    .from("attendance_logs")
    .insert({ child_id: childId, classroom_id: classroomId, status: "present", check_in_at: now });
  return done(error);
}

export async function checkOut(childId: string): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase } = s;
  const { error } = await supabase
    .from("attendance_logs")
    .update({ status: "checked_out", check_out_at: new Date().toISOString() })
    .eq("child_id", childId)
    .eq("date", torontoToday())
    .eq("status", "present");
  return done(error);
}

export async function joinRoom(classroomId: string): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase, user } = s;
  // Leave any room first: one open shift per person.
  await supabase
    .from("staff_shifts")
    .update({ ended_at: new Date().toISOString() })
    .eq("profile_id", user.id)
    .is("ended_at", null);
  const { error } = await supabase.from("staff_shifts").insert({ classroom_id: classroomId });
  return done(error);
}

export async function leaveRoom(): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase, user } = s;
  const { error } = await supabase
    .from("staff_shifts")
    .update({ ended_at: new Date().toISOString() })
    .eq("profile_id", user.id)
    .is("ended_at", null);
  return done(error);
}

const LOGGABLE: Enums<"activity_type">[] = ["meal", "bathroom", "photo", "note"];

export async function logActivity(input: {
  childId: string;
  classroomId: string;
  type: Enums<"activity_type">;
  details?: Json;
  notes?: string;
  mediaPath?: string;
}): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase, user } = s;
  if (!LOGGABLE.includes(input.type)) return { error: "Not allowed." };

  const media: string[] = [];
  if (input.mediaPath) {
    // The photo must sit in this child's own folder.
    const { data: child } = await supabase.from("children").select("location_id").eq("id", input.childId).single();
    if (!child || !input.mediaPath.startsWith(`${child.location_id}/${input.childId}/`)) {
      return { error: "Photo upload failed." };
    }
    media.push(input.mediaPath);
  }

  const { error } = await supabase.from("daily_activities").insert({
    child_id: input.childId,
    classroom_id: input.classroomId,
    logged_by: user.id,
    activity_type: input.type,
    details: input.details ?? {},
    notes: input.notes?.trim().slice(0, 1000) || null,
    media_urls: media,
  });
  return done(error);
}

export async function startNap(childId: string, classroomId: string): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase, user } = s;
  const { error } = await supabase.from("daily_activities").insert({
    child_id: childId,
    classroom_id: classroomId,
    logged_by: user.id,
    activity_type: "nap",
    details: { start: new Date().toISOString() },
  });
  return done(error);
}

export async function endNap(activityId: string): Promise<Result> {
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { supabase } = s;
  const { data: nap } = await supabase
    .from("daily_activities")
    .select("details")
    .eq("id", activityId)
    .eq("activity_type", "nap")
    .single();
  if (!nap) return { error: "Nap not found." };
  const details = { ...(nap.details as Record<string, Json>), end: new Date().toISOString() };
  const { error } = await supabase.from("daily_activities").update({ details }).eq("id", activityId);
  return done(error);
}
