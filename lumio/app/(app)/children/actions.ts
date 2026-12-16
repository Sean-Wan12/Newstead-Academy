"use server";

import { revalidatePath } from "next/cache";
import { createClient, getProfile } from "@/utils/supabase/server";
import { torontoToday } from "@/lib/dates";
import { canManage } from "@/lib/roles";

type Result = { error?: string; id?: string };

const SAVE_FAILED = "Couldn't save. Try again.";

// Admins and directors only. RLS also limits a director to their own centre.
async function manager() {
  const profile = await getProfile();
  if (!profile) return { error: "You've been signed out. Sign in again to save." };
  if (!canManage(profile.role)) return { error: "Only admins and directors can change this." };
  return { supabase: await createClient() };
}

function done(error: { message: string } | null, id?: string): Result {
  if (error) {
    console.error(error);
    return { error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return { id };
}

const clean = (value: string, max: number) => value.trim().slice(0, max) || null;

function isDate(value: string) {
  const d = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export type ChildInput = {
  firstName: string;
  lastName: string;
  dob: string;
  // A class, or a centre for a child who has no class yet.
  place: string;
  startDate: string;
  allergies: string;
  medicalNotes: string;
};

export async function saveChild(input: ChildInput, childId?: string): Promise<Result> {
  const m = await manager();
  if (!m.supabase) return { error: m.error };
  const { supabase } = m;

  const first = clean(input.firstName, 80);
  const last = clean(input.lastName, 80);
  const today = torontoToday();
  if (!first || !last) return { error: "Enter a first and last name." };
  if (!isDate(input.dob) || input.dob > today || input.dob < `${Number(today.slice(0, 4)) - 14}${today.slice(4)}`) {
    return { error: "Check the date of birth." };
  }
  if (input.startDate && !isDate(input.startDate)) return { error: "Check the start date." };

  // The centre comes from the class itself, so the two can never disagree.
  const [kind, id] = input.place.split(":");
  let location_id: string | undefined;
  if (kind === "room") {
    const { data } = await supabase.from("classrooms").select("location_id").eq("id", id).single();
    location_id = data?.location_id;
  } else if (kind === "centre") {
    const { data } = await supabase.from("locations").select("id").eq("id", id).single();
    location_id = data?.id;
  }
  if (!location_id) return { error: "Choose a class." };
  const classroom_id = kind === "room" ? id : null;

  const row = {
    first_name: first,
    last_name: last,
    dob: input.dob,
    location_id,
    classroom_id,
    start_date: input.startDate || null,
    allergies: clean(input.allergies, 500),
    medical_notes: clean(input.medicalNotes, 2000),
  };

  if (!childId) {
    const { data, error } = await supabase.from("children").insert(row).select("id").single();
    return done(error, data?.id);
  }

  const { data: before } = await supabase.from("children").select("classroom_id, location_id").eq("id", childId).single();
  if (!before) return { error: "That child isn't available." };
  const moving = before.classroom_id !== classroom_id;
  if (moving) {
    // Moving a checked-in child would leave them counted in one room and listed in another.
    const { data: here, error } = await supabase
      .from("attendance_logs")
      .select("id")
      .eq("child_id", childId)
      .eq("date", today)
      .eq("status", "present");
    if (error) return done(error);
    if (here.length) return { error: `${first} is checked in. Check them out before changing their class.` };
  }
  const { error } = await supabase.from("children").update(row).eq("id", childId);
  return done(error, childId);
}

// Keeps the child's records. Nothing is deleted.
export async function setEnrolled(childId: string, enrolled: boolean): Promise<Result> {
  const m = await manager();
  if (!m.supabase) return { error: m.error };
  const { supabase } = m;
  const today = torontoToday();

  if (!enrolled) {
    const { data: here, error } = await supabase
      .from("attendance_logs")
      .select("id")
      .eq("child_id", childId)
      .eq("date", today)
      .eq("status", "present");
    if (error) return done(error);
    if (here.length) return { error: "Check them out first, then mark them as left." };
  }
  const { data: child } = await supabase.from("children").select("start_date").eq("id", childId).single();
  if (!child) return { error: "That child isn't available." };
  // Someone who leaves before their start date never started.
  const start_date = !enrolled && child.start_date && child.start_date > today ? null : child.start_date;
  const { error } = await supabase
    .from("children")
    .update({ is_active: enrolled, end_date: enrolled ? null : today, start_date })
    .eq("id", childId);
  return done(error);
}

export type ContactInput = {
  name: string;
  relationship: string;
  phone: string;
  email: string;
  canPickUp: boolean;
  isEmergency: boolean;
};

export async function saveContact(childId: string, input: ContactInput, contactId?: string): Promise<Result> {
  const m = await manager();
  if (!m.supabase) return { error: m.error };
  const { supabase } = m;

  const name = clean(input.name, 120);
  const phone = clean(input.phone, 40);
  const email = clean(input.email, 200);
  if (!name) return { error: "Enter a name." };
  if (!phone && !email) return { error: "Add a phone number or an email." };
  if (phone && phone.replace(/\D/g, "").length < 7) return { error: "Check the phone number." };
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: "Check the email address." };
  if (input.isEmergency && !phone) return { error: "An emergency contact needs a phone number." };

  const row = {
    name,
    relationship: clean(input.relationship, 60),
    phone,
    email,
    can_pick_up: input.canPickUp,
    is_emergency: input.isEmergency,
  };
  const { data, error } = contactId
    ? await supabase.from("child_contacts").update(row).eq("id", contactId).eq("child_id", childId).select("id")
    : await supabase.from("child_contacts").insert({ ...row, child_id: childId }).select("id");
  if (!error && !data.length) return { error: SAVE_FAILED };
  return done(error);
}

export async function removeContact(childId: string, contactId: string): Promise<Result> {
  const m = await manager();
  if (!m.supabase) return { error: m.error };
  const { data, error } = await m.supabase.from("child_contacts").delete().eq("id", contactId).eq("child_id", childId).select("id");
  if (!error && !data.length) return { error: SAVE_FAILED };
  return done(error);
}
