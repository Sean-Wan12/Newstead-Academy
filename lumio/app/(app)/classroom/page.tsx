import { redirect } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { getMyRoomId, getRooms } from "@/lib/rooms";
import { getProfile } from "@/utils/supabase/server";

// Each room has its own page. This sends people to the one they're working in, or their first.
export default async function ClassroomPage() {
  const profile = await getProfile();
  if (!profile) return null;
  const [rooms, mine] = await Promise.all([getRooms(), getMyRoomId()]);
  const room = rooms.find((r) => r.id === mine) ?? (profile.role === "admin" ? undefined : rooms[0]);
  if (room) redirect(`/classroom/${room.id}`);
  if (profile.role === "admin") redirect("/admin");
  return <EmptyState title="No rooms yet" text="This centre has no classrooms set up." />;
}
