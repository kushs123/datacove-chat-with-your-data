"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Waves } from "lucide-react";

import { cn } from "@/lib/utils";
import { rooms } from "@/lib/mock";
import { Button } from "@/components/ui/button";

const statusDot: Record<string, string> = {
  ready: "bg-emerald-500",
  onboarding: "bg-amber-500",
  "needs input": "bg-blue-500",
};

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r bg-card">
      <div className="flex h-14 items-center gap-2 border-b px-4">
        <Link href="/" className="flex items-center gap-2">
          <Waves className="size-5 text-blue-500" />
          <span className="text-sm font-semibold tracking-tight">DataCove</span>
        </Link>
      </div>

      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Data rooms
        </span>
        <Button size="icon" variant="ghost" className="size-6" aria-label="New room" asChild>
          <Link href="/rooms/new">
            <Plus className="size-4" />
          </Link>
        </Button>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2">
        {rooms.map((room) => {
          const href = `/rooms/${room.id}`;
          const active = pathname === href;
          return (
            <Link
              key={room.id}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors",
                active
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  statusDot[room.status]
                )}
              />
              <span className="truncate">{room.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
          <div className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
            KS
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">Kushagra Singh</p>
            <p className="truncate text-xs text-muted-foreground">Acme Inc.</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
