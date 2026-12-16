import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChildProfile } from "@/components/children/child-profile";
import { createClient, getProfile } from "@/utils/supabase/server";
import { isLocationId as isId } from "@/lib/location";
import { getCentres } from "@/lib/places";
import { canManage } from "@/lib/roles";

type Props = { params: Promise<{ childId: string }> };

// RLS hides children at other centres, so they come back as not found.
const getChild = cache(async (id: string) => {
  if (!isId(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("children").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? notFound();
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const child = await getChild((await params).childId);
  return { title: `${child.first_name} ${child.last_name}`, description: "Class, health notes and contacts." };
}

export default async function ChildPage({ params }: Props) {
  const child = await getChild((await params).childId);
  const supabase = await createClient();
  const [profile, contacts, centres] = await Promise.all([
    getProfile(),
    supabase.from("child_contacts").select("*").eq("child_id", child.id).order("created_at"),
    getCentres(),
  ]);
  if (!profile) return null;
  if (contacts.error) throw new Error(contacts.error.message);

  return <ChildProfile child={child} contacts={contacts.data} centres={centres} canEdit={canManage(profile.role)} />;
}
