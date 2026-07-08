import Link from "next/link";
import { ArrowRight, Plus, Table2, Target } from "lucide-react";

import { rooms } from "@/lib/mock";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { connectorMeta, tint } from "@/components/source-meta";

const statusBadge: Record<
  string,
  { label: string; variant: "success" | "secondary" | "muted" }
> = {
  ready: { label: "Ready", variant: "success" },
  onboarding: { label: "Onboarding", variant: "secondary" },
  "needs input": { label: "Needs input", variant: "muted" },
};

export default function DashboardPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <header className="flex h-14 shrink-0 items-center justify-between border-b px-8">
        <h1 className="text-sm font-medium">Data rooms</h1>
        <Button size="sm" asChild>
          <Link href="/rooms/new">
            <Plus /> New room
          </Link>
        </Button>
      </header>

      <div className="mx-auto w-full max-w-6xl px-8 py-10">
        <div className="mb-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Your data rooms
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Each room is an isolated workspace. Connect a source and the
            onboarding agent builds a semantic layer you can chat with.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => {
            const badge = statusBadge[room.status];
            return (
              <Link key={room.id} href={`/rooms/${room.id}`} className="group">
                <Card className="h-full transition-colors group-hover:border-foreground/20">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{room.name}</CardTitle>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <CardDescription className="line-clamp-2">
                      {room.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      {room.sources.map((s) => {
                        const { Icon, label, color } = connectorMeta[s.kind];
                        return (
                          <span
                            key={s.id}
                            title={label}
                            style={{ backgroundColor: tint(color, 0.12), color }}
                            className="flex size-8 items-center justify-center rounded-md"
                          >
                            <Icon className="size-4" />
                          </span>
                        );
                      })}
                    </div>
                  </CardContent>
                  <CardFooter className="justify-between text-xs text-muted-foreground">
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1">
                        <Table2 className="size-3.5" /> {room.tableCount} tables
                      </span>
                      <span className="flex items-center gap-1">
                        <Target className="size-3.5" /> {room.kpiCount} KPIs
                      </span>
                    </div>
                    <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
                  </CardFooter>
                </Card>
              </Link>
            );
          })}

          <Link
            href="/rooms/new"
            className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
          >
            <Plus className="size-5" />
            <span className="text-sm font-medium">New data room</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
