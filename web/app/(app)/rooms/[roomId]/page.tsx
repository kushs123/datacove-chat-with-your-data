import Link from "next/link";
import { notFound } from "next/navigation";
import { Settings } from "lucide-react";

import { getRoom, sampleChat, seedVersions } from "@/lib/mock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChatPanel } from "@/components/chat/chat-panel";
import { RoomContext } from "@/components/room-context";

const statusBadge: Record<
  string,
  { label: string; variant: "success" | "secondary" | "muted" }
> = {
  ready: { label: "Ready", variant: "success" },
  onboarding: { label: "Onboarding", variant: "secondary" },
  "needs input": { label: "Needs input", variant: "muted" },
};

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  const room = getRoom(roomId);
  if (!room) notFound();

  const badge = statusBadge[room.status];
  const messages = sampleChat[room.id] ?? [];
  const versions = seedVersions(room);
  const currentVersion = versions[versions.length - 1].version;

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b px-6">
          <h1 className="text-sm font-medium">{room.name}</h1>
          <Badge variant={badge.variant}>{badge.label}</Badge>
          <Badge variant="muted">v{currentVersion}</Badge>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              Updated {room.updatedAt}
            </span>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/rooms/${room.id}/settings`}>
                <Settings /> Settings
              </Link>
            </Button>
          </div>
        </header>
        <ChatPanel roomName={room.name} initialMessages={messages} />
      </div>
      <RoomContext room={room} />
    </div>
  );
}
