import { RoomHeader } from "@/components/classroom/room-header";
import { centreName } from "@/components/centre-name";
import { getMyRoomId, getRoom, getRoomToday } from "@/lib/rooms";
import { createClient, getProfile } from "@/utils/supabase/server";

type Props = { children: React.ReactNode; params: Promise<{ roomId: string }> };

// Stays put while moving between a room's own pages.
export default async function RoomLayout({ children, params }: Props) {
  const { roomId } = await params;
  const room = await getRoom(roomId);
  const supabase = await createClient();
  const [today, mine, profile, centre] = await Promise.all([
    getRoomToday(room.id),
    getMyRoomId(),
    getProfile(),
    supabase.from("locations").select("name").eq("id", room.location_id).single(),
  ]);

  return (
    <>
      <RoomHeader
        room={{ id: room.id, name: room.name }}
        // Both centres have a Toddler 1, so admins see which one this is.
        centre={profile?.role === "admin" && centre.data ? centreName(centre.data.name) : null}
        maxRatio={room.max_ratio}
        present={today.present}
        staff={today.staff}
        inThisRoom={mine === room.id}
      />
      <div className="mt-8">{children}</div>
    </>
  );
}
