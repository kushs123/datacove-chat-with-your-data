import { notFound } from "next/navigation";

import { getRoom } from "@/lib/mock";
import { RoomSettings } from "@/components/room-settings";

export default async function RoomSettingsPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  const room = getRoom(roomId);
  if (!room) notFound();

  return <RoomSettings room={room} />;
}
