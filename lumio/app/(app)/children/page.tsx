import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Directory } from "@/components/children/directory";
import { createClient, getProfile } from "@/utils/supabase/server";
import { getCentres } from "@/lib/places";
import { canManage } from "@/lib/roles";

export const metadata: Metadata = {
  title: "Children",
  description: "Every child at your centre: class, age, allergies and contacts.",
};

export default async function ChildrenPage() {
  const profile = await getProfile();
  if (!profile) return null;
  if (!canManage(profile.role)) redirect("/classroom");

  const supabase = await createClient();
  const [children, contacts, centres] = await Promise.all([
    supabase.from("children").select("id, first_name, last_name, dob, allergies, classroom_id, location_id, is_active").order("first_name"),
    supabase.from("child_contacts").select("child_id, is_emergency"),
    getCentres(),
  ]);
  const failed = children.error ?? contacts.error;
  if (failed) throw new Error(failed.message);

  const reachable = new Set((contacts.data ?? []).filter((c) => c.is_emergency).map((c) => c.child_id));
  return <Directory centres={centres} kids={(children.data ?? []).map((c) => ({ ...c, hasEmergency: reachable.has(c.id) }))} />;
}
