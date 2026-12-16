import type { Metadata } from "next";
import { Attendance } from "@/components/classroom/roster";
import { getRoom, getRoomToday } from "@/lib/rooms";

type Props = { params: Promise<{ roomId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const room = await getRoom((await params).roomId);
  return { title: `${room.name} attendance`, description: `Check children in and out of ${room.name} and watch the room ratio.` };
}

export default async function AttendancePage({ params }: Props) {
  const { roomId } = await params;
  const { children } = await getRoomToday(roomId);
  return <Attendance classroomId={roomId} kids={children} />;
}
