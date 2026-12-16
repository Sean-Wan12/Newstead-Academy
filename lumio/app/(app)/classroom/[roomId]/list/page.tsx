import type { Metadata } from "next";
import { ClassList } from "@/components/children/class-list";
import { createClient } from "@/utils/supabase/server";
import { getRoom } from "@/lib/rooms";

type Props = { params: Promise<{ roomId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const room = await getRoom((await params).roomId);
  return { title: `${room.name} class list`, description: `Everyone in ${room.name}, with ages, allergies and who to call.` };
}

export default async function ClassListPage({ params }: Props) {
  const room = await getRoom((await params).roomId);
  const supabase = await createClient();
  const { data: kids, error } = await supabase
    .from("children")
    .select("id, first_name, last_name, dob, allergies, medical_notes")
    .eq("classroom_id", room.id)
    .eq("is_active", true)
    .order("first_name");
  if (error) throw new Error(error.message);
  const contacts = await supabase
    .from("child_contacts")
    .select("id, child_id, name, relationship, phone")
    .in("child_id", kids.map((k) => k.id))
    .eq("is_emergency", true)
    .order("created_at");
  if (contacts.error) throw new Error(contacts.error.message);

  return <ClassList kids={kids.map((k) => ({ ...k, emergency: contacts.data.filter((c) => c.child_id === k.id) }))} />;
}
