import type { Metadata } from "next";
import { DayLog } from "@/components/classroom/roster";
import { getRoom, getRoomToday } from "@/lib/rooms";

type Props = { params: Promise<{ roomId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const room = await getRoom((await params).roomId);
  return { title: `${room.name} daily log`, description: `Meals, naps, diapers, photos and notes in ${room.name} today.` };
}

export default async function DayPage({ params }: Props) {
  const { roomId } = await params;
  const { children } = await getRoomToday(roomId);
  return <DayLog classroomId={roomId} kids={children} />;
}
