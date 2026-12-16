import "server-only";
import { centreName, inCentreOrder } from "@/components/centre-name";
import { createClient } from "@/utils/supabase/server";
import { getRooms } from "@/lib/rooms";

export type Centre = { id: string; name: string; rooms: { id: string; name: string }[] };

// Every centre this person may see, with its classes in age order.
export async function getCentres(): Promise<Centre[]> {
  const supabase = await createClient();
  const [{ data, error }, rooms] = await Promise.all([supabase.from("locations").select("id, name"), getRooms()]);
  if (error) throw new Error(error.message);
  return inCentreOrder(data).map((l) => ({
    id: l.id,
    name: centreName(l.name),
    rooms: rooms.filter((r) => r.location_id === l.id).map((r) => ({ id: r.id, name: r.name })),
  }));
}
