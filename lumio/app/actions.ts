"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { HOME_FOR_ROLE } from "@/lib/roles";
import { LOCATION_COOKIE } from "@/lib/location";

export type SignInState = { error?: string };

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  // Same message for wrong email or wrong password, so nobody can probe which emails exist.
  if (error || !data.user) return { error: "Email or password is incorrect." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  if (!profile) {
    await supabase.auth.signOut();
    return { error: "Your account isn't set up yet. Ask your centre." };
  }
  redirect(HOME_FOR_ROLE[profile.role]);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(LOCATION_COOKIE);
  redirect("/login");
}

// Admin location switcher. This only changes what's shown; RLS still decides what's allowed.
export async function setLocation(locationId: string) {
  const store = await cookies();
  if (locationId === "all") store.delete(LOCATION_COOKIE);
  else store.set(LOCATION_COOKIE, locationId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  revalidatePath("/", "layout");
}
