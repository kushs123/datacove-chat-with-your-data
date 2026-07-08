import Link from "next/link";
import { X } from "lucide-react";

import { CreateRoomWizard } from "@/components/new-room/create-room-wizard";

export default function NewRoomPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <header className="flex h-14 shrink-0 items-center justify-between border-b px-6">
        <h1 className="text-sm font-medium">New data room</h1>
        <Link
          href="/"
          className="text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Cancel"
        >
          <X className="size-4" />
        </Link>
      </header>
      <CreateRoomWizard />
    </div>
  );
}
